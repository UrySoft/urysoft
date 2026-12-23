# Publicació Android: web i Google Play

Cada nova versió d'una aplicació distribuïda pels dos canals és una única feina de publicació amb dues variants. S'han de mantenir alineats els noms de versió i les funcionalitats, conservant els mecanismes de pagament i actualització de cada canal.

- Recuperar el codi font corresponent, crear els dos paquets (APK web i AAB Play), conservar les claus de signatura originals i verificar package, versionName, versionCode i certificats. No canviar claus de signatura sense avaluar la compatibilitat.
- Web: conservar PayPal/llicències pròpies quan correspongui (les apps gratuïtes continuen gratuïtes); no afegir Google Play Billing al paquet web. Validar l'APK, publicar-la, actualitzar la portada, la fitxa i el feed d'actualització amb el SHA-256 exacte, i verificar els enllaços públics.
- Google Play: conservar Google Play Billing quan correspongui. Validar l'AAB, enviar a producció d'acord amb les declaracions aplicables i mantenir la distribució autoritzada. Verificar l'estat i la versió activa després de l'aprovació.
- No donar la feina per tancada mentre un dels canals sigui pendent. Registrar l'estat concret i el següent pas, distingint lliurament a revisió de disponibilitat pública.
- Arxivar fonts i artefactes de manera segura, sense credencials ni claus privades en repositoris públics. Documentar resultats de proves i limitacions, especialment si falta validació física o de pagament.
