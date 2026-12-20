// Start the helper under Task Scheduler's interactive user token. A child of the
// MSIX ChatGPT app can inherit its Job object and die when Codex is restarted.
// This is an on-demand launcher, with no timer, startup trigger, or credentials.
function standaloneLaunchScript(executable) {
  if (typeof executable !== 'string' || !/^[A-Za-z]:\\/.test(executable) || /[\r\n]/.test(executable)) throw new Error('Invalid desktop executable path');
  const quoted = executable.replace(/'/g, "''");
  return `$ErrorActionPreference = 'Stop'
$taskName = 'CodexAccountTravel-Standalone'
$userName = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute '${quoted}' -Argument '--independent-launch --travel-view-check'
$principal = New-ScheduledTaskPrincipal -UserId $userName -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances Parallel -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $taskName -Action $action -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
`;
}
module.exports = { standaloneLaunchScript };
