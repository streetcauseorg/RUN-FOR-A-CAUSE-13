param([Parameter(Mandatory)][string]$Phone,[Parameter(Mandatory)][string]$Volunteer)
Set-Location $PSScriptRoot
$secret=Read-Host "New password (8-200 characters)" -AsSecureString
$OutputEncoding=[System.Text.UTF8Encoding]::new($false)
([System.Net.NetworkCredential]::new("",$secret)).Password | node --env-file-if-exists=.env.local lib/create-account.mjs $Phone $Volunteer
