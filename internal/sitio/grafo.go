package sitio

import (
	"cmp"
	"fmt"
	"math"
	"slices"
	"strings"
	"unicode/utf16"
)

const (
	grafoIzquierda = 64
	grafoCabecera  = 60
	grafoHueco     = 164
	grafoAncho     = 150
	grafoAlto      = 74
	grafoFila      = 104
)

type grafoNodo struct {
	id, titulo, bloque, nivel, desde              string
	paso, x, y, ancho                             int
	material                                      M
	requiere                                      []string
	junto                                         *grafoNodo
	necesita, ayuda, habilita, ayudaA, opcionales []*grafoNodo
}

type grafoPlan struct {
	nodos, omitidos []*grafoNodo
	final           *grafoNodo
	pasos           []int
	carriles        []grafoCarril
	ancho, alto     int
}

type grafoCarril struct {
	bloque   string
	x, ancho int
	celdas   map[int][]*grafoNodo
}

func grafoCortar(texto string, letras, maximo int) []string {
	palabras := strings.Fields(texto)
	if len(palabras) == 0 {
		return []string{""}
	}
	if strings.HasPrefix(texto, " ") {
		palabras = append([]string{""}, palabras...)
	}
	if strings.HasSuffix(texto, " ") {
		palabras = append(palabras, "")
	}
	var lineas []string
	for _, palabra := range palabras {
		i := len(lineas) - 1
		if i >= 0 && len(utf16.Encode([]rune(lineas[i]+" "+palabra))) <= letras {
			lineas[i] += " " + palabra
		} else {
			lineas = append(lineas, palabra)
		}
	}
	if len(lineas) > maximo {
		lineas = lineas[:maximo]
		lineas[maximo-1] = strings.TrimRight(lineas[maximo-1], " ,.;:") + "…"
	}
	return lineas
}

func (c *contexto) grafoCalcular(carrera M) *grafoPlan {
	g := &grafoPlan{ancho: grafoIzquierda}
	materiales := map[string]M{}
	for _, m := range c.i.Materias {
		if m["carrera"] == carrera["id"] {
			materiales[s(m["id"])] = m
		}
	}
	porID := map[string]*grafoNodo{}
	materias := lista(carrera["materias"])
	for _, m := range materias {
		id := s(m["id"])
		bloque := s(m["bloque"])
		if m["bloque"] == nil {
			bloque = c.t("grafo.sinBloque")
		}
		material := materiales[id]
		if con, ok := m["conMaterial"]; ok {
			if !si(con) {
				material = nil
			} else if material == nil {
				material = m
			}
		}
		a := &grafoNodo{id: id, titulo: s(m["titulo"]), bloque: bloque, nivel: s(m["con_niveles"]), desde: s(m["desde"]), paso: n(m["paso"]), ancho: grafoAncho, material: material, requiere: cadenas(m["requiere"])}
		porID[id] = a
		g.nodos = append(g.nodos, a)
		g.pasos = append(g.pasos, a.paso)
	}
	slices.Sort(g.pasos)
	g.pasos = slices.Compact(g.pasos)
	g.alto = grafoCabecera + len(g.pasos)*grafoFila + 8
	carriles := map[string]int{}
	for i, a := range g.nodos {
		a.y = grafoCabecera + slices.Index(g.pasos, a.paso)*grafoFila + (grafoFila-grafoAlto)/2
		if a.nivel == "" {
			// El proyecto final pide todas las demás obligatorias, al menos dos.
			otras, exigidas := 0, 0
			for j, b := range g.nodos {
				if b.nivel != "" {
					if materias[i]["junto_con"] == b.id || materias[j]["junto_con"] == a.id {
						a.opcionales = append(a.opcionales, b)
					}
				} else if b != a {
					otras++
					if slices.Contains(a.requiere, b.id) {
						exigidas++
					}
				}
			}
			if g.final == nil && otras > 1 && exigidas == otras {
				g.final = a
				for _, b := range g.nodos {
					if b.nivel == "" && slices.Contains(a.requiere, b.id) {
						a.necesita = append(a.necesita, b)
					}
				}
				continue
			}
		}
		a.junto = porID[s(materias[i]["junto_con"])]
		// Al saltear una optativa, sus requisitos siguen siendo necesarios.
		vistos := map[string]bool{}
		var visitar func(*grafoNodo)
		visitar = func(b *grafoNodo) {
			for _, id := range b.requiere {
				o := porID[id]
				if o == nil || vistos[id] {
					continue
				}
				vistos[id] = true
				if o.nivel != "" {
					visitar(o)
				} else {
					a.necesita = append(a.necesita, o)
					o.habilita = append(o.habilita, a)
				}
			}
		}
		visitar(a)
		for _, id := range a.requiere {
			if o := porID[id]; o != nil && o.nivel != "" {
				a.ayuda = append(a.ayuda, o)
				o.ayudaA = append(o.ayudaA, a)
			}
		}
		j, ok := carriles[a.bloque]
		if !ok {
			j = len(g.carriles)
			carriles[a.bloque] = j
			g.carriles = append(g.carriles, grafoCarril{bloque: a.bloque, celdas: map[int][]*grafoNodo{}})
		}
		col := &g.carriles[j]
		col.celdas[a.paso] = append(col.celdas[a.paso], a)
		col.ancho = max(col.ancho, len(col.celdas[a.paso])*grafoHueco)
	}
	for i := range g.carriles {
		col := &g.carriles[i]
		col.x = g.ancho
		g.ancho += col.ancho
		for _, celda := range col.celdas {
			inicio := col.x + (col.ancho-len(celda)*grafoHueco)/2
			for j, a := range celda {
				a.x = inicio + j*grafoHueco + (grafoHueco-grafoAncho)/2
			}
		}
	}
	if a := g.final; a != nil {
		a.ancho = min(g.ancho-grafoIzquierda, 2*grafoHueco+grafoAncho)
		a.x = grafoIzquierda + (g.ancho-grafoIzquierda-a.ancho)/2
		a.habilita = nil
	}
	slices.SortStableFunc(g.nodos, func(a, b *grafoNodo) int { return cmp.Or(a.y-b.y, a.x-b.x) })
	for _, a := range g.nodos {
		if a.nivel != "" {
			g.omitidos = append(g.omitidos, a)
		}
	}
	return g
}

func (a *grafoNodo) puerto(otros []*grafoNodo, otro *grafoNodo) float64 {
	if len(otros) == 1 {
		return float64(a.x + a.ancho/2)
	}
	slices.SortStableFunc(otros, func(b, c *grafoNodo) int { return cmp.Or(b.x-c.x, b.y-c.y) })
	x := float64(a.x+18) + float64((a.ancho-36)*slices.Index(otros, otro))/float64(len(otros)-1)
	return math.Round(x*10) / 10
}

func grafoFlecha(a, b *grafoNodo) string {
	y1, y2 := a.y+grafoAlto, b.y-6
	if y2 > y1 {
		x1 := a.puerto(slices.Concat(a.habilita, a.ayudaA), b)
		x2 := b.puerto(slices.Concat(b.necesita, b.ayuda), a)
		curva := min(48, (y2-y1)/2+12)
		return fmt.Sprintf("M%g %d C%g %d %g %d %g %d", x1, y1, x1, y1+curva, x2, y2-curva, x2, y2)
	}
	x1, x2 := a.x, b.x+b.ancho+6
	if a.x < b.x {
		x1, x2 = a.x+a.ancho, b.x-6
	}
	y1, y2 = a.y+grafoAlto/2, b.y+grafoAlto/2
	medio := float64(x1+x2) / 2
	return fmt.Sprintf("M%d %d C%g %d %g %d %d %d", x1, y1, medio, y1, medio, y2, x2, y2)
}

func grafoJunta(a, b *grafoNodo) string {
	x1, x2 := a.x+a.ancho, b.x
	y1, y2 := a.y+grafoAlto/2, b.y+grafoAlto/2
	if a.y != b.y {
		if b.x-a.x >= a.ancho {
			y1, y2 = a.y+grafoAlto-10, b.y+10
			if a.y > b.y {
				y1, y2 = a.y+10, b.y+grafoAlto-10
			}
		} else {
			if a.y > b.y {
				a, b = b, a
			}
			x1, x2 = a.x+a.ancho-12, b.x+b.ancho-12
			y1, y2 = a.y+grafoAlto, b.y
		}
	}
	return fmt.Sprintf("M%d %d L%d %d", x1, y1, x2, y2)
}
