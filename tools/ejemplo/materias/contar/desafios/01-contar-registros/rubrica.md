La parte escrita, de hasta 150 palabras: cómo comprobaste la cuenta y qué no demuestra tu comprobación.

| Criterio | Todavía no | Logrado | Destacado |
|---|---|---|---|
| Comprobación | No dice cómo contó | Dice qué comando usó y qué miró | Además compara con una segunda forma de contar |
| Límites | No menciona límites | Dice un caso en que la cuenta podría fallar | Además dice cómo lo detectaría |

**Ejemplos (ficticios).**

- *Todavía no:* "Conté y dio que el mayor es b.txt."
- *Logrado:* "Usé `wc -l` sobre cada archivo. Si un archivo no termina en salto de renglón, `wc -l` cuenta uno menos."
- *Destacado:* "Usé `wc -l` y lo comparé con `grep -c ''`, que cuenta también el último renglón sin salto. Coincidieron en todos los archivos."
