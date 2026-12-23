import csv
import sys

with open(sys.argv[1], encoding="utf-8") as archivo:
    filas = list(csv.reader(archivo))[1:]

tardes = 0
for _, prevista, salida in filas:
    tarde = int(salida) - int(prevista) > 10
    tardes += tarde

print(f"{tardes} de {len(filas)} salieron tarde")
