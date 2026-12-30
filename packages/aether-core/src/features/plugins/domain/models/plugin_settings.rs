use super::{AllowedPath, CommandApproval, IgnoredAllowedPath, LocalHost};

#[derive(Debug, Default, Clone)]
pub struct PluginSettings {
    pub allowed_hosts: Vec<String>,
    /// Local hosts the user let the plugin reach at a non-public address (see [`LocalHost`]).
    /// Never edited from the settings form: one is added by confirming the offer an
    /// `addressBlocked` failure makes, and only taken back.
    pub local_hosts: Vec<LocalHost>,
    /// Folders the user gave the plugin, on top of the ones the core mounts for every plugin.
    pub allowed_paths: Vec<AllowedPath>,
    /// Saved folders that were not read, each with why. Never mounted or granted, but written
    /// back as they were, so a save does not delete a hand-edited entry.
    pub ignored_paths: Vec<IgnoredAllowedPath>,

    /// API version at which the user force-enabled this plugin.
    /// When the launcher updates to a different API version, this is cleared
    /// and the user must re-confirm.
    pub force_enabled_at_api_version: Option<String>,

    /// Commands the user approved for good. Never edited from the settings form: an approval is
    /// added by answering the question a plugin's command raises, and only taken back.
    pub command_approvals: Vec<CommandApproval>,
}

impl PluginSettings {
    /// These settings with only the access `agreed` gives too. What gives nothing stays: the
    /// folders that were not read, and the force-enable.
    #[must_use]
    pub fn within(mut self, agreed: &Self) -> Self {
        self.allowed_hosts
            .retain(|host| agreed.allowed_hosts.contains(host));
        self.local_hosts
            .retain(|host| agreed.local_hosts.contains(host));
        self.allowed_paths
            .retain(|path| agreed.allowed_paths.iter().any(|had| had.covers(path)));
        self.command_approvals.retain(|approval| {
            agreed
                .command_approvals
                .iter()
                .any(|had| had.covers(&approval.identity, &approval.plugin_sha256))
        });
        self
    }

    /// Whether every access these settings give is in `agreed` too.
    #[must_use]
    pub fn is_within(&self, agreed: &Self) -> bool {
        let kept = self.clone().within(agreed);

        kept.allowed_hosts.len() == self.allowed_hosts.len()
            && kept.local_hosts.len() == self.local_hosts.len()
            && kept.allowed_paths.len() == self.allowed_paths.len()
            && kept.command_approvals.len() == self.command_approvals.len()
    }
}
