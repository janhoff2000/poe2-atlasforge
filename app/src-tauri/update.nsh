!macro NSIS_HOOK_PREINSTALL
  StrCmp $UpdateMode 1 +3
  MessageBox MB_ICONSTOP "Open Wraeforge to install this update, or download the full setup."
  Abort

  ; NSIS keys the install location by product name. Follow an old install
  ; only when that copy of the app staged this exact engine update.
  IfFileExists "$INSTDIR\atlasforge-updates\${VERSION}\pob2\src\HeadlessWrapper.lua" engine_ready
  Push $0
  ReadRegStr $0 SHCTX "${MANUKEY}\PoE2 Atlasforge" ""
  StrCmp $0 "" legacy_done
  IfFileExists "$0\${MAINBINARYNAME}.exe" 0 legacy_done
  IfFileExists "$0\atlasforge-updates\${VERSION}\pob2\src\HeadlessWrapper.lua" 0 legacy_done
  StrCpy $INSTDIR $0
  SetOutPath "$INSTDIR"
  legacy_done:
  Pop $0
  engine_ready:
  IfFileExists "$INSTDIR\atlasforge-updates\${VERSION}\pob2\src\HeadlessWrapper.lua" +3
  MessageBox MB_ICONSTOP "Use the full Wraeforge setup for a new installation."
  Abort
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Retire the duplicate uninstall entry only after a successful in-place update.
  Push $0
  ReadRegStr $0 SHCTX "${WINDOWSUNINSTKEY}\PoE2 Atlasforge" "InstallLocation"
  StrCmp $0 '$\"$INSTDIR$\"' 0 +2
  DeleteRegKey SHCTX "${WINDOWSUNINSTKEY}\PoE2 Atlasforge"
  Pop $0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  IfFileExists "$INSTDIR\pob2\src\HeadlessWrapper.lua" 0 +2
  RMDir /r "$INSTDIR\pob2"
  RMDir /r "$INSTDIR\atlasforge-updates"
!macroend
