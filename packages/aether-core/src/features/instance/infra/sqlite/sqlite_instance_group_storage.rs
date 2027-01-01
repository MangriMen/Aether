use async_trait::async_trait;
use sqlx::{Sqlite, SqliteConnection, SqlitePool, Transaction};
use tracing::warn;

use crate::features::instance::{
    InstanceError, InstanceGroup, InstanceGroupEdit, InstanceGroupId, InstanceGroupName,
    InstanceGroupStorage, InstanceId,
};

pub struct SqliteInstanceGroupStorage {
    pool: SqlitePool,
}

impl SqliteInstanceGroupStorage {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    /// Takes the write lock up front: what a change reads stays true until it commits.
    async fn begin_write(&self) -> Result<Transaction<'static, Sqlite>, InstanceError> {
        self.pool
            .begin_with("BEGIN IMMEDIATE")
            .await
            .map_err(InstanceError::storage)
    }
}

/// `name_key` is the only thing of a group that has to be unique, its fresh id aside.
fn name_error(err: sqlx::Error, name: &InstanceGroupName) -> InstanceError {
    match err {
        sqlx::Error::Database(e) if e.is_unique_violation() => InstanceError::GroupNameTaken {
            name: name.as_str().to_owned(),
        },
        err => InstanceError::storage(err),
    }
}

async fn add_members(
    conn: &mut SqliteConnection,
    group_id: &str,
    instance_ids: &[InstanceId],
) -> Result<(), InstanceError> {
    for instance_id in instance_ids {
        let instance_id = instance_id.as_str();
        // Selected from `instances`: one removed in the meantime is left out.
        sqlx::query!(
            "INSERT INTO instance_group_members (group_id, instance_id)
             SELECT ?, id FROM instances WHERE id = ?
             ON CONFLICT DO NOTHING",
            group_id,
            instance_id
        )
        .execute(&mut *conn)
        .await
        .map_err(InstanceError::storage)?;
    }
    Ok(())
}

#[async_trait]
impl InstanceGroupStorage for SqliteInstanceGroupStorage {
    async fn list(&self) -> Result<Vec<InstanceGroup>, InstanceError> {
        // One statement, so the groups and their members are of one moment.
        let rows = sqlx::query!(
            r#"
            SELECT g.id AS "id!", g.name AS "name!", m.instance_id AS "instance_id?"
            FROM instance_groups g
            LEFT JOIN instance_group_members m ON m.group_id = g.id
            ORDER BY g.position, g.id, m.instance_id
            "#
        )
        .fetch_all(&self.pool)
        .await
        .map_err(InstanceError::storage)?;

        let mut groups: Vec<InstanceGroup> = Vec::new();
        for row in rows {
            let Ok(id) = row.id.parse::<InstanceGroupId>() else {
                warn!("A stored group has no usable id: {:?}", row.id);
                continue;
            };
            if groups.last().is_none_or(|group| group.id != id) {
                groups.push(InstanceGroup {
                    id,
                    name: InstanceGroupName::from_stored(row.name),
                    instance_ids: Vec::new(),
                });
            }
            let member = row.instance_id.and_then(|instance_id| {
                InstanceId::try_from(instance_id)
                    .inspect_err(|e| warn!("A member of a group has no usable id: {e}"))
                    .ok()
            });
            if let (Some(group), Some(member)) = (groups.last_mut(), member) {
                group.instance_ids.push(member);
            }
        }
        Ok(groups)
    }

    async fn create(&self, group: &InstanceGroup) -> Result<(), InstanceError> {
        let id = group.id.to_string();
        let name = group.name.as_str();
        let key = group.name.key();

        let mut tx = self.begin_write().await?;
        sqlx::query!(
            "INSERT INTO instance_groups (id, name, name_key, position)
             SELECT ?, ?, ?, COALESCE(MAX(position) + 1, 0) FROM instance_groups",
            id,
            name,
            key
        )
        .execute(&mut *tx)
        .await
        .map_err(|e| name_error(e, &group.name))?;
        add_members(&mut tx, &id, &group.instance_ids).await?;
        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn edit(
        &self,
        id: InstanceGroupId,
        edit: &InstanceGroupEdit,
    ) -> Result<(), InstanceError> {
        let id = id.to_string();
        let mut tx = self.begin_write().await?;

        sqlx::query!("SELECT id FROM instance_groups WHERE id = ?", id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(InstanceError::storage)?
            .ok_or(InstanceError::GroupNotFound)?;

        if let Some(new_name) = &edit.name {
            let name = new_name.as_str();
            let key = new_name.key();
            sqlx::query!(
                "UPDATE instance_groups SET name = ?, name_key = ? WHERE id = ?",
                name,
                key,
                id
            )
            .execute(&mut *tx)
            .await
            .map_err(|e| name_error(e, new_name))?;
        }

        for instance_id in &edit.remove_instance_ids {
            let instance_id = instance_id.as_str();
            sqlx::query!(
                "DELETE FROM instance_group_members WHERE group_id = ? AND instance_id = ?",
                id,
                instance_id
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }
        add_members(&mut tx, &id, &edit.add_instance_ids).await?;

        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn move_before(
        &self,
        id: InstanceGroupId,
        before: Option<InstanceGroupId>,
    ) -> Result<(), InstanceError> {
        let id = id.to_string();
        let before = before.map(|before| before.to_string());
        let mut tx = self.begin_write().await?;

        let mut order =
            sqlx::query_scalar!(r#"SELECT id AS "id!" FROM instance_groups ORDER BY position, id"#)
                .fetch_all(&mut *tx)
                .await
                .map_err(InstanceError::storage)?;

        if !order.contains(&id)
            || before
                .as_ref()
                .is_some_and(|before| !order.contains(before))
        {
            return Err(InstanceError::GroupNotFound);
        }
        if before.as_ref() == Some(&id) {
            return Ok(());
        }

        order.retain(|other| *other != id);
        let target = before
            .and_then(|before| order.iter().position(|other| *other == before))
            .unwrap_or(order.len());
        order.insert(target, id);

        for (position, group_id) in (0_i64..).zip(&order) {
            sqlx::query!(
                "UPDATE instance_groups SET position = ? WHERE id = ?",
                position,
                group_id
            )
            .execute(&mut *tx)
            .await
            .map_err(InstanceError::storage)?;
        }

        tx.commit().await.map_err(InstanceError::storage)
    }

    async fn remove(&self, id: InstanceGroupId) -> Result<(), InstanceError> {
        let id = id.to_string();
        // The membership goes with the group by the cascade.
        sqlx::query!("DELETE FROM instance_groups WHERE id = ?", id)
            .execute(&self.pool)
            .await
            .map(|_| ())
            .map_err(InstanceError::storage)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::instance::infra::SqliteInstanceStorage;
    use crate::features::instance::{
        BrokenInstanceSource, Instance, InstanceBuilder, InstanceName, InstanceStorage,
    };
    use crate::features::minecraft::{GameVersion, ModLoader};

    fn instance(id: &str) -> Instance {
        InstanceBuilder::new(
            InstanceId::try_from(id).unwrap(),
            InstanceName::parse(id).unwrap(),
            GameVersion::parse("1.21.1").unwrap(),
            ModLoader::Fabric,
        )
        .build()
    }

    fn ids(values: &[&str]) -> Vec<InstanceId> {
        values
            .iter()
            .map(|value| InstanceId::try_from(*value).unwrap())
            .collect()
    }

    fn name(value: &str) -> InstanceGroupName {
        InstanceGroupName::parse(value).unwrap()
    }

    fn rename(value: &str) -> InstanceGroupEdit {
        InstanceGroupEdit {
            name: Some(name(value)),
            ..InstanceGroupEdit::default()
        }
    }

    async fn setup(instance_ids: &[&str]) -> (SqliteInstanceStorage, SqliteInstanceGroupStorage) {
        let instances = SqliteInstanceStorage::in_memory().await;
        for id in instance_ids {
            instances.upsert(&instance(id)).await.unwrap();
        }
        let groups = SqliteInstanceGroupStorage::new(instances.pool().clone());
        (instances, groups)
    }

    async fn create(
        groups: &SqliteInstanceGroupStorage,
        title: &str,
        members: &[&str],
    ) -> Result<InstanceGroupId, InstanceError> {
        let group = InstanceGroup {
            id: InstanceGroupId::generate(),
            name: name(title),
            instance_ids: ids(members),
        };
        groups.create(&group).await.map(|()| group.id)
    }

    /// The groups as `(name, members)`, in their order.
    async fn listed(groups: &SqliteInstanceGroupStorage) -> Vec<(String, Vec<String>)> {
        groups
            .list()
            .await
            .unwrap()
            .into_iter()
            .map(|group| {
                let members = group.instance_ids.iter().map(ToString::to_string).collect();
                (group.name.as_str().to_owned(), members)
            })
            .collect()
    }

    async fn names(groups: &SqliteInstanceGroupStorage) -> Vec<String> {
        listed(groups).await.into_iter().map(|(n, _)| n).collect()
    }

    fn group(title: &str, members: &[&str]) -> (String, Vec<String>) {
        (
            title.to_owned(),
            members.iter().map(ToString::to_string).collect(),
        )
    }

    #[tokio::test]
    async fn should_list_groups_with_members_in_order_of_creation_when_created() {
        let (_instances, groups) = setup(&["a", "b"]).await;

        create(&groups, "Tests", &["b", "a"]).await.unwrap();
        create(&groups, "Main", &["a"]).await.unwrap();
        create(&groups, "Empty", &[]).await.unwrap();

        assert_eq!(
            listed(&groups).await,
            [
                group("Tests", &["a", "b"]),
                group("Main", &["a"]),
                group("Empty", &[]),
            ]
        );
    }

    #[tokio::test]
    async fn should_refuse_the_name_when_another_group_has_it_in_another_case() {
        let (_instances, groups) = setup(&[]).await;
        let main = create(&groups, "Основные", &[]).await.unwrap();
        create(&groups, "Tests", &[]).await.unwrap();

        for taken in [" ОСНОВНЫЕ ", "tests"] {
            let result = create(&groups, taken, &[]).await;
            assert!(matches!(result, Err(InstanceError::GroupNameTaken { .. })));
        }
        groups.edit(main, &rename("ОСНОВНЫЕ")).await.unwrap();

        assert_eq!(names(&groups).await, ["ОСНОВНЫЕ", "Tests"]);
    }

    #[tokio::test]
    async fn should_add_and_remove_members_when_edited() {
        let (_instances, groups) = setup(&["a", "b"]).await;
        let main = create(&groups, "Main", &["a"]).await.unwrap();

        let edit = InstanceGroupEdit {
            name: None,
            add_instance_ids: ids(&["b", "b", "gone"]),
            remove_instance_ids: ids(&["a"]),
        };
        groups.edit(main, &edit).await.unwrap();
        groups.edit(main, &edit).await.unwrap();

        assert_eq!(listed(&groups).await, [group("Main", &["b"])]);
        let missing = groups.edit(InstanceGroupId::generate(), &edit).await;
        assert!(matches!(missing, Err(InstanceError::GroupNotFound)));
    }

    #[tokio::test]
    async fn should_keep_members_when_edit_takes_a_used_name() {
        let (_instances, groups) = setup(&["a", "b"]).await;
        let main = create(&groups, "Main", &["a"]).await.unwrap();
        create(&groups, "Tests", &[]).await.unwrap();

        let edit = InstanceGroupEdit {
            name: Some(name("tests")),
            add_instance_ids: ids(&["b"]),
            remove_instance_ids: ids(&["a"]),
        };
        let result = groups.edit(main, &edit).await;

        assert!(matches!(result, Err(InstanceError::GroupNameTaken { .. })));
        assert_eq!(
            listed(&groups).await,
            [group("Main", &["a"]), group("Tests", &[])]
        );
    }

    #[tokio::test]
    async fn should_drop_membership_when_instance_or_broken_record_is_removed() {
        let (instances, groups) = setup(&["a", "b", "c"]).await;
        create(&groups, "Main", &["a", "b", "c"]).await.unwrap();

        instances.remove(&ids(&["a"])[0]).await.unwrap();
        // A record that cannot be read stays in its groups until it is removed.
        sqlx::query("UPDATE instances SET created_at = 'x' WHERE id = 'b'")
            .execute(instances.pool())
            .await
            .unwrap();
        assert_eq!(listed(&groups).await, [group("Main", &["b", "c"])]);
        instances.remove_record("b").await.unwrap();
        instances.upsert(&instance("a")).await.unwrap();
        instances.upsert(&instance("b")).await.unwrap();

        assert_eq!(listed(&groups).await, [group("Main", &["c"])]);
    }

    #[tokio::test]
    async fn should_keep_membership_when_instance_is_written_again() {
        let (instances, groups) = setup(&["a"]).await;
        create(&groups, "Main", &["a"]).await.unwrap();

        instances.upsert(&instance("a")).await.unwrap();
        instances
            .update(
                &ids(&["a"])[0],
                Box::new(|instance| {
                    instance.time_played += 1;
                    Ok(true)
                }),
            )
            .await
            .unwrap();

        assert_eq!(listed(&groups).await, [group("Main", &["a"])]);
    }

    #[tokio::test]
    async fn should_keep_instances_when_group_is_removed() {
        let (instances, groups) = setup(&["a"]).await;
        let main = create(&groups, "Main", &["a"]).await.unwrap();

        groups.remove(main).await.unwrap();
        groups.remove(main).await.unwrap();

        assert_eq!(listed(&groups).await, []);
        instances.get(&ids(&["a"])[0]).await.unwrap();
    }

    #[tokio::test]
    async fn should_reorder_groups_when_one_is_moved() {
        let (_instances, groups) = setup(&[]).await;
        let a = create(&groups, "a", &[]).await.unwrap();
        let b = create(&groups, "b", &[]).await.unwrap();
        let c = create(&groups, "c", &[]).await.unwrap();

        groups.move_before(c, Some(a)).await.unwrap();
        assert_eq!(names(&groups).await, ["c", "a", "b"]);
        groups.move_before(c, Some(b)).await.unwrap();
        assert_eq!(names(&groups).await, ["a", "c", "b"]);
        groups.move_before(a, None).await.unwrap();
        assert_eq!(names(&groups).await, ["c", "b", "a"]);
        groups.move_before(b, Some(b)).await.unwrap();
        assert_eq!(names(&groups).await, ["c", "b", "a"]);

        groups.remove(b).await.unwrap();
        for (moved, before) in [(a, Some(b)), (b, None), (b, Some(b))] {
            let result = groups.move_before(moved, before).await;
            assert!(matches!(result, Err(InstanceError::GroupNotFound)));
        }
        // After the last one, though the removal left a gap in the positions.
        create(&groups, "d", &[]).await.unwrap();
        assert_eq!(names(&groups).await, ["c", "a", "d"]);
    }
}
