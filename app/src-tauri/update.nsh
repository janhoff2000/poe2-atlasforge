!macro NSIS_HOOK_PREINSTALL
  StrCmp $UpdateMode 1 +3
  MessageBox MB_ICONSTOP "Open Atlasforge to install this update, or download the full setup."
  Abort
  IfFileExists "$INSTDIR\atlasforge-updates\${VERSION}\pob2\src\HeadlessWrapper.lua" +3
  MessageBox MB_ICONSTOP "Use the full Atlasforge setup for a new installation."
  Abort
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  IfFileExists "$INSTDIR\pob2\src\HeadlessWrapper.lua" 0 +2
  RMDir /r "$INSTDIR\pob2"
  RMDir /r "$INSTDIR\atlasforge-updates"
!macroend
