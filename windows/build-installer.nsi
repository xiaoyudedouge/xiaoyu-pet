
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APPNAME "小鱼陪你打游戏"
!define APPVERSION "2.7.10"

Name "${APPNAME}"
OutFile "../dist/小鱼陪你打游戏-2.7.10-安装版.exe"
InstallDir "$LOCALAPPDATA\Programs\小鱼陪你打游戏"
InstallDirRegKey HKCU "Software\小鱼陪你打游戏" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64

VIProductVersion "2.7.10.0"
VIAddVersionKey /LANG=2052 "ProductName" "小鱼陪你打游戏"
VIAddVersionKey /LANG=2052 "FileDescription" "小鱼陪你打游戏 安装程序"
VIAddVersionKey /LANG=2052 "FileVersion" "2.7.10.0"
VIAddVersionKey /LANG=2052 "ProductVersion" "2.7.10"
VIAddVersionKey /LANG=2052 "CompanyName" "小鱼"
VIAddVersionKey /LANG=2052 "LegalCopyright" "小鱼陪你打游戏"

!define MUI_ICON "../dist/app.ico"
!define MUI_UNICON "../dist/app.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "小鱼要住进你电脑了"
!define MUI_WELCOMEPAGE_TEXT "这条蓝色大肥鱼会待在桌面上，陪你打游戏、听你说话、读直播弹幕。$\r$\n$\r$\n装完点桌面图标就能用。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\小鱼陪你打游戏.exe"
!define MUI_FINISHPAGE_RUN_TEXT "立刻把小鱼放出来"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Section "install"
  ; 旧版关不掉（close 只做了 hide），文件会被占用导致覆盖失败，装之前先强杀
  nsExec::Exec 'taskkill /F /IM "小鱼陪你打游戏.exe"'
  Pop $0
  Sleep 900

  SetOutPath "$INSTDIR"
  ; 用 * 而不是 *.*：内置语音引擎里 espeak-ng-data 有一批无扩展名的字典文件，
  ; *.* 在部分平台上会漏掉它们，导致 piper 起不来
  File /r "../dist/win-unpacked/*"
  File "/oname=icon.ico" "icon.ico"

  CreateShortCut "$DESKTOP\小鱼陪你打游戏.lnk" "$INSTDIR\小鱼陪你打游戏.exe" "" "$INSTDIR\icon.ico" 0
  CreateDirectory "$SMPROGRAMS\小鱼陪你打游戏"
  CreateShortCut "$SMPROGRAMS\小鱼陪你打游戏\小鱼陪你打游戏.lnk" "$INSTDIR\小鱼陪你打游戏.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortCut "$SMPROGRAMS\小鱼陪你打游戏\卸载小鱼.lnk" "$INSTDIR\Uninstall.exe"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\小鱼陪你打游戏" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "DisplayName" "小鱼陪你打游戏"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "Publisher" "小鱼"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "DisplayIcon" "$INSTDIR\小鱼陪你打游戏.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "NoRepair" 1

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\小鱼陪你打游戏.lnk"
  Delete "$SMPROGRAMS\小鱼陪你打游戏\小鱼陪你打游戏.lnk"
  nsExec::Exec 'taskkill /F /IM "小鱼陪你打游戏.exe"'
  Delete "$SMPROGRAMS\小鱼陪你打游戏\卸载小鱼.lnk"
  RMDir "$SMPROGRAMS\小鱼陪你打游戏"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏"
  DeleteRegKey HKCU "Software\小鱼陪你打游戏"
SectionEnd
