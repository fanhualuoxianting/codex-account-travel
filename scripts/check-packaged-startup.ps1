$ErrorActionPreference = 'Stop'
$travelQaRoot = Join-Path $PSScriptRoot '..\travel-qa\packaged-startup'
$travelQaRoot = [IO.Path]::GetFullPath($travelQaRoot)
$travelQaHome = Join-Path $travelQaRoot 'home'
$travelQaStore = Join-Path $travelQaRoot 'store'
[void][IO.Directory]::CreateDirectory($travelQaHome)
[void][IO.Directory]::CreateDirectory($travelQaStore)
$claims = @{sub='synthetic-packaged-check';email='synthetic@example.invalid';'https://api.openai.com/auth'=@{chatgpt_account_id='synthetic-workspace'}} | ConvertTo-Json -Compress
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($claims)).TrimEnd('=').Replace('+','-').Replace('/','_')
$synthetic = @{auth_mode='chatgpt';tokens=@{access_token='SYNTHETIC_ONLY';refresh_token='SYNTHETIC_ONLY';id_token=('e30.'+$encoded+'.synthetic')}} | ConvertTo-Json -Depth 4 -Compress
[IO.File]::WriteAllText((Join-Path $travelQaHome 'auth.json'),$synthetic)
$launch = New-Object Diagnostics.ProcessStartInfo
$launch.FileName = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\travel-release-0.2.2\win-unpacked\Codex Account Travel.exe'))
$launch.Arguments = '--travel-smoke'
$launch.UseShellExecute = $false
$launch.EnvironmentVariables['CODEX_HOME'] = $travelQaHome
$launch.EnvironmentVariables['CODEX_TRAVEL_STORE_ROOT'] = $travelQaStore
$child = [Diagnostics.Process]::Start($launch)
if (-not $child.WaitForExit(20000)) { throw 'Packaged isolated startup timed out; test process left intact.' }
$result = Get-Content -LiteralPath (Join-Path $travelQaStore 'startup-result.json') -Raw | ConvertFrom-Json
if (-not $result.ok -or -not $result.hasCurrentCredential -or -not $result.independentCodexHome) { throw 'Packaged startup checks failed.' }
[pscustomobject]@{PackagedStartup=$result;ExitCode=$child.ExitCode;Credentials='Synthetic only'} | ConvertTo-Json -Compress
