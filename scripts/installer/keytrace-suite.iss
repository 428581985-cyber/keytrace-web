; Inno Setup 6 installer script for KeyTrace Suite (Windows x64)
; User data under {app}\data and %USERPROFILE%\.keytrace is preserved across upgrades.

#ifndef AppVersion
  #define AppVersion "0.0.0-dev"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\suite-stage"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\dist"
#endif
#ifndef OutputBaseFilename
  #define OutputBaseFilename "KeyTrace-Suite-Setup-dev-win-x64"
#endif

[Setup]
AppId={{7A9E4B12-8C3D-4F5A-9B2E-6D1C0E8A4F21}
AppName=KeyTrace Suite
AppVersion={#AppVersion}
AppVerName=KeyTrace Suite {#AppVersion}
AppPublisher=KeyTrace
AppPublisherURL=https://keytrace.me/
AppSupportURL=https://github.com/428581985-cyber/keytrace-web/issues
AppUpdatesURL=https://github.com/428581985-cyber/keytrace-web/releases
DefaultDirName={localappdata}\KeyTrace Suite
DefaultGroupName=KeyTrace Suite
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename={#OutputBaseFilename}
SetupIconFile=..\..\root\public\favicon.ico
UninstallDisplayIcon={app}\keytrace\keytrace.exe
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional icons:"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\KeyTrace Suite"; Filename: "{app}\Start-KeyTrace-Suite.bat"; WorkingDir: "{app}"; IconFilename: "{app}\keytrace\keytrace.exe"
Name: "{group}\KeyTrace Web Only"; Filename: "{app}\Start-Web-Only.bat"; WorkingDir: "{app}"; IconFilename: "{app}\keytrace\keytrace.exe"
Name: "{group}\Uninstall KeyTrace Suite"; Filename: "{uninstallexe}"
Name: "{autodesktop}\KeyTrace Suite"; Filename: "{app}\Start-KeyTrace-Suite.bat"; WorkingDir: "{app}"; IconFilename: "{app}\keytrace\keytrace.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Start-KeyTrace-Suite.bat"; Description: "Launch KeyTrace Suite now"; Flags: nowait postinstall skipifsilent shellexec
