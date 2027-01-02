
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

; 离线版安装包：自带 Qwen3-0.6B + Qwen3-1.7B 两档 GGUF 模型（resources/models），装完不用下载。
; 离线版是独立应用（appId com.xiaoyu.gamepet.offline、productName 带「离线版」、独立安装目录/用户数据），
; 可与标准版并存；win-unpacked 由 electron-builder 用离线版参数打出，主程序名 小鱼陪你打游戏·离线版.exe。
; 用 zlib 压缩（GGUF 本身几乎压不动，lzma 会慢很多）；标准版仍发便携版 exe。
!define APPNAME "小鱼陪你打游戏·离线版"
!define APPVERSION "2.9.12"

Name "${APPNAME}"
OutFile "../dist/小鱼陪你打游戏-2.9.12-离线版-安装版.exe"
InstallDir "$LOCALAPPDATA\Programs\小鱼陪你打游戏 离线版"
InstallDirRegKey HKCU "Software\小鱼陪你打游戏 离线版" "InstallDir"
RequestExecutionLevel user
SetCompressor zlib

VIProductVersion "2.9.12.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=2052 "FileDescription" "小鱼陪你打游戏 离线版 安装程序（自带 Qwen3-0.6B / 1.7B 本地模型）"
VIAddVersionKey /LANG=2052 "FileVersion" "2.9.12.0"
VIAddVersionKey /LANG=2052 "ProductVersion" "2.9.12"
VIAddVersionKey /LANG=2052 "CompanyName" "小鱼"
VIAddVersionKey /LANG=2052 "LegalCopyright" "小鱼陪你打游戏"

!define MUI_ICON "../dist/app.ico"
!define MUI_UNICON "../dist/app.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "小鱼离线版要住进你电脑了"
!define MUI_WELCOMEPAGE_TEXT "这个离线版安装包已经自带 Qwen3-0.6B（极速）和 Qwen3-1.7B（好一点）两档本地模型，装上不用再联网下载。$\r$\n$\r$\n装之前留够约 1.7GB 空间；装完点桌面图标就能用。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\小鱼陪你打游戏·离线版.exe"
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
  nsExec::Exec 'taskkill /F /IM "小鱼陪你打游戏·离线版.exe"'
  Pop $0
  nsExec::Exec 'taskkill /F /IM "小鱼陪你打游戏.exe"'
  Pop $0
  Sleep 900

  SetOutPath "$INSTDIR"
  File /r "../dist/win-unpacked/*"
  File "/oname=icon.ico" "icon.ico"

  CreateShortCut "$DESKTOP\小鱼陪你打游戏·离线版.lnk" "$INSTDIR\小鱼陪你打游戏·离线版.exe" "" "$INSTDIR\icon.ico" 0
  CreateDirectory "$SMPROGRAMS\小鱼陪你打游戏·离线版"
  CreateShortCut "$SMPROGRAMS\小鱼陪你打游戏·离线版\小鱼陪你打游戏·离线版.lnk" "$INSTDIR\小鱼陪你打游戏·离线版.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortCut "$SMPROGRAMS\小鱼陪你打游戏·离线版\卸载小鱼·离线版.lnk" "$INSTDIR\Uninstall.exe"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "Software\小鱼陪你打游戏 离线版" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "DisplayName" "小鱼陪你打游戏·离线版"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "Publisher" "小鱼"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "DisplayIcon" "$INSTDIR\小鱼陪你打游戏·离线版.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "NoRepair" 1

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\小鱼陪你打游戏·离线版.lnk"
  Delete "$SMPROGRAMS\小鱼陪你打游戏·离线版\小鱼陪你打游戏·离线版.lnk"
  nsExec::Exec 'taskkill /F /IM "小鱼陪你打游戏·离线版.exe"'
  Pop $0
  Delete "$SMPROGRAMS\小鱼陪你打游戏·离线版\卸载小鱼·离线版.lnk"
  RMDir "$SMPROGRAMS\小鱼陪你打游戏·离线版"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\小鱼陪你打游戏 离线版"
  DeleteRegKey HKCU "Software\小鱼陪你打游戏 离线版"
SectionEnd
