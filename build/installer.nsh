; Pintasan pemulihan di Start Menu: bisa dijalankan walaupun aplikasinya sendiri tidak mau terbuka.
!macro customInstall
  CreateShortCut "$SMPROGRAMS\${PRODUCT_NAME} - Pemulihan Sistem.lnk" "$INSTDIR\PEMULIHAN_SISTEM.bat" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
!macroend
!macro customUnInstall
  Delete "$SMPROGRAMS\${PRODUCT_NAME} - Pemulihan Sistem.lnk"
!macroend
