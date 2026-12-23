---
original: 9d971d9aef1e
---
# Counting with figures (5 min)

Fictional text to test the site: an image, a formula and a diagram in the same reading.

## An image

![Three growing bars: a file with 1, 2 and 3 lines](img/renglones.svg)

A PNG screenshot, which the site serves as WebP and narrower:

![A file with the lines one, two and three, each marked with its number](img/archivo.png)

## A formula

If every line ends with a [line break](https://en.wikipedia.org/wiki/Newline), a file with $n$ lines has $s = n$ breaks. If the last one doesn't end with a break:

$$
s = n - 1 \qquad \text{and} \qquad \sum_{i=1}^{n} 1 = n
$$

And a long one, which scrolls on a phone:

$$
s = \underbrace{1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1}_{n \text{ lines}} - 1 = \sum_{i=1}^{n} 1 - 1 = n - 1
$$

A price is not a formula: from $5 to $10.

## Two code blocks

One that fits in the column:

```sh
wc -l uno.txt
```

And one that does not fit, and scrolls:

```sh
printf 'uno\ndos\ntres\n' > renglones.txt && wc -l renglones.txt && grep -c '' renglones.txt && awk 'END { print NR }' renglones.txt
```

## A diagram

```mermaid
flowchart LR
  accTitle: How a line is counted
  accDescr: The file goes through wc -l, which counts the line breaks and gives a number.
  A[File] --> B(wc -l)
  B -->|counts breaks| C[Number]
```
