# Contar con figuras (5 min)

Texto ficticio para probar el sitio: una imagen, una fórmula y un diagrama en la misma lectura.

## Una imagen

![Tres barras que crecen: un archivo de 1, de 2 y de 3 renglones](img/renglones.svg)

Una captura en PNG, que el sitio sirve en WebP y más angosta:

![Un archivo con los renglones uno, dos y tres, cada uno marcado con su número](img/archivo.png)

## Una fórmula

Si cada renglón termina con un [salto de línea](https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea), un archivo de $n$ renglones tiene $s = n$ saltos. Si el último no termina con salto:

$$
s = n - 1 \qquad \text{y} \qquad \sum_{i=1}^{n} 1 = n
$$

Un precio no es una fórmula: de $5 a $10.

## Un diagrama

```mermaid
flowchart LR
  accTitle: Cómo se cuenta un renglón
  accDescr: El archivo pasa por wc -l, que cuenta los saltos de línea y da un número.
  A[Archivo] --> B(wc -l)
  B -->|cuenta saltos| C[Número]
```
