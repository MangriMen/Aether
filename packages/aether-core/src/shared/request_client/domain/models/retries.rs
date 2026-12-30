/// How long a request goes on asking a server that does not answer. Said where the request is
/// made: the same address may serve a screen and an install.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Retries {
    /// For what an install fails without, and for the files it downloads: outlasts an outage of
    /// half a minute.
    #[default]
    Full,
    /// For what a person waits to see, a catalog or a list of versions: fails within seconds.
    Brief,
}
