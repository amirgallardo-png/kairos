@echo off
rem ============================================================
rem  KAIROS - lancement en un double-clic
rem  Demarre le petit serveur local puis ouvre l'app.
rem  Laisser cette fenetre noire ouverte pendant l'utilisation
rem  (la fermer = arreter le serveur ; tes taches, elles, restent
rem  enregistrees sur cet ordinateur).
rem ============================================================
title Kairos - serveur local
start "" "http://localhost:8643/index.html"
python -m http.server 8643 --directory "%~dp0"
