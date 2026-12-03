#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

#define AppName "Smart CP"
#define AppPublisher "Smart CP"
#define Payload "dist\installer-payload"

[Setup]
AppId={{B237CB30-EC32-4533-901A-25E8BD80B274}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\Smart CP
DefaultGroupName=Smart CP
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=admin
OutputDir=dist\installer
OutputBaseFilename=SmartCP_Setup
SetupIconFile={#Payload}\smartcp.ico
UninstallDisplayIcon={app}\smartcp.ico
VersionInfoVersion={#AppVersion}.0
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
Uninstallable=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a Desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Dirs]
Name: "{commonappdata}\Smart CP"
Name: "{commonappdata}\Smart CP\config"
Name: "{commonappdata}\Smart CP\data"
Name: "{commonappdata}\Smart CP\logs"
Name: "{commonappdata}\Smart CP\backups"

[Files]
Source: "dist\installer-payload\ServiceHost\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "dist\installer-payload\node.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "dist\installer-payload\NODE-LICENSE.txt"; DestDir: "{app}\licenses"; DestName: "NODE-LICENSE.txt"; Flags: ignoreversion
Source: "dist\installer-payload\smartcp.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "artifacts\api-server\dist\index.mjs"; DestDir: "{app}\api"; Flags: ignoreversion
Source: "artifacts\api-server\dist\initialize-database.mjs"; DestDir: "{app}\api"; Flags: ignoreversion
Source: "artifacts\api-server\dist\bootstrap-superadmin.mjs"; DestDir: "{app}\api"; Flags: ignoreversion
Source: "artifacts\smart-cp\dist\public\*"; DestDir: "{app}\public"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "scripts\windows\Install-PostgreSQL.ps1"; DestDir: "{app}\support"; Flags: ignoreversion
Source: "scripts\windows\Install-SmartCPService.ps1"; DestDir: "{app}\support"; Flags: ignoreversion
Source: "scripts\windows\Configure-SmartCP.ps1"; DestDir: "{app}\support"; Flags: ignoreversion
Source: "scripts\windows\Open-SmartCP.ps1"; DestDir: "{app}\support"; Flags: ignoreversion

[Icons]
Name: "{group}\Smart CP"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\support\Open-SmartCP.ps1"""; WorkingDir: "{app}"; IconFilename: "{app}\smartcp.ico"
Name: "{autodesktop}\Smart CP"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\support\Open-SmartCP.ps1"""; WorkingDir: "{app}"; IconFilename: "{app}\smartcp.ico"; Tasks: desktopicon

[Run]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\support\Open-SmartCP.ps1"""; Description: "Launch Smart CP"; Flags: postinstall skipifsilent nowait

[UninstallRun]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\support\Install-SmartCPService.ps1"" -Action Remove -AppDirectory ""{app}"" -DataDirectory ""{commonappdata}\Smart CP"""; RunOnceId: "RemoveSmartCPService"; Flags: runhidden waituntilterminated

[Code]
var
  ProductKeyPage: TInputQueryWizardPage;

procedure InitializeWizard;
begin
  ProductKeyPage := CreateInputQueryPage(wpSelectDir,
    'Product key',
    'Enter a product key if one was provided.',
    'Product keys are not validated by this version of Smart CP. Licensing integration is pending.');
  ProductKeyPage.Add('Product key (not validated):', False);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
  PowerShell: String;
  Parameters: String;
begin
  Result := '';
  PowerShell := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
  Parameters := '-NoProfile -ExecutionPolicy Bypass -Command "$service = Get-Service -Name ''SmartCP'' -ErrorAction SilentlyContinue; if ($service -and $service.Status -ne ''Stopped'') { Stop-Service -Name ''SmartCP'' -Force; $service.WaitForStatus(''Stopped'', [TimeSpan]::FromSeconds(60)) }"';
  if not Exec(PowerShell, Parameters, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    Result := 'Could not stop the existing Smart CP service before updating.';
  if (Result = '') and (ResultCode <> 0) then
    Result := 'The existing Smart CP service did not stop. Close Smart CP and retry setup.';
end;

procedure RunPowerShellStep(const ScriptName, Arguments, FailureMessage: String);
var
  ResultCode: Integer;
  PowerShell: String;
  ScriptPath: String;
  Parameters: String;
begin
  PowerShell := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
  ScriptPath := ExpandConstant('{app}\support\' + ScriptName);
  Parameters := '-NoProfile -ExecutionPolicy Bypass -File "' + ScriptPath + '" ' + Arguments;
  if not Exec(PowerShell, Parameters, ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    RaiseException(FailureMessage);
  if ResultCode <> 0 then
    RaiseException(FailureMessage + ' Review the setup message and logs before retrying.');
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  DataDirectory: String;
  CommonArguments: String;
begin
  if CurStep = ssPostInstall then
  begin
    DataDirectory := ExpandConstant('{commonappdata}\Smart CP');
    CommonArguments := '-AppDirectory "' + ExpandConstant('{app}') + '" -DataDirectory "' + DataDirectory + '"';

    RunPowerShellStep('Install-PostgreSQL.ps1', '',
      'PostgreSQL setup failed. Smart CP installation cannot continue.');
    RunPowerShellStep('Install-SmartCPService.ps1', '-Action Prepare ' + CommonArguments,
      'Smart CP service preparation failed.');
    RunPowerShellStep('Configure-SmartCP.ps1', CommonArguments,
      'Smart CP database configuration failed. Existing data was preserved.');
    RunPowerShellStep('Install-SmartCPService.ps1', '-Action Start ' + CommonArguments,
      'Smart CP service or database verification failed.');
  end;
end;
