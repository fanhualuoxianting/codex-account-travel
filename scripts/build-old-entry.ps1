$ErrorActionPreference = 'Stop'
$source = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'OldEntryLauncher.cs'))
Add-Type -TypeDefinition $source -Language CSharp -ReferencedAssemblies System.dll,System.Windows.Forms.dll -OutputAssembly (Join-Path $PSScriptRoot 'old-entry-v0.2.4.exe') -OutputType WindowsApplication
