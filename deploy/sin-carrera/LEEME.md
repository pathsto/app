Carpeta vacía a propósito. docker-compose.yml la usa como copia local de una carrera cuando no se indica ninguna
con CARRERA_LOCAL o CONTENT_DIR, y como copia local de la base de materias comunes cuando no se indica BASE_LOCAL:
en ese caso el build clona de GitHub todas las carreras y las bases de carreras.json.
