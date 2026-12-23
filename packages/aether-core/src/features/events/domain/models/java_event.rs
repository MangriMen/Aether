/// What the UI shows of the Java installations.
#[derive(Debug, Clone)]
pub enum JavaEvent {
    /// An install started or ended, however it ended: the active versions and the installed
    /// Javas are to be read again.
    InstallationsChanged,
}
