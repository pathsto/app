package modelo

import (
	"cmp"
	"encoding/json"
	"fmt"
	"maps"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

// El orden de las propiedades también forma parte de la huella de cada trozo.
var avanceCampos = map[string]string{
	"catalogo":     "ambito clase antes",
	"evaluaciones": "ambito materia",
	"clases":       "id numero pasos titulo materia href caminos",
	"planes":       "id titulo paso requiere href ambito clasesEnPrograma clases profundizar conNiveles noFrena evaluacion anteriores terminados revertidas desafios",
	"evaluacion":   "verdaderoFalso pares criterios esenciales clases todas fuera posiciones version",
	"regla":        "verdaderoFalso pares criterios esenciales clases todas fuera posiciones",
	"pares":        "caso variante consigna_incierta",
	"criterios":    "logrado destacado prefijo nombre repasar",
	"posiciones":   "sin_version versiones",
	"versiones":    "version ids criterios esenciales pares prueba profundizar clases cubria",
	"prueba":       "total aprueba minimo_por_criterio criterios sorteados clases",
	"anteriores":   "de a ambito hasta provisoria evaluadas clases",
	"terminados":   "armado clases programa nuevos",
	"revertidas":   "armado clases optativas evaluacion",
	"repasos":      "ambito materia titulo href evaluarte vf casos regla desafios",
	"vf":           "href minimoPorCriterio criterios",
	"repasar":      "texto href",
	"casos":        "criterios ids",
	"desafios":     "numero titulo href",
	"decisiones":   "ambito clase id pregunta enunciado opciones correcta paso materia href",
}

func avanceJSON(clave string, v any) string {
	var b strings.Builder
	switch x := v.(type) {
	case M:
		b.WriteByte('{')
		claves := strings.Fields(avanceCampos[clave])
		if len(claves) == 0 || clave == "clases" && x["titulo"] == nil {
			claves = slices.SortedFunc(maps.Keys(x), func(a, b string) int { return cmp.Or(cmp.Compare(N(a), N(b)), cmp.Compare(a, b)) })
		}
		n := 0
		for _, k := range claves {
			if valor, ok := x[k]; ok {
				if n > 0 {
					b.WriteByte(',')
				}
				b.WriteString(JSON(k))
				b.WriteByte(':')
				b.WriteString(avanceJSON(k, valor))
				n++
			}
		}
		if n != len(x) {
			panic(fmt.Errorf("Mi avance: campos sin ordenar en %s: %v", clave, slices.Sorted(maps.Keys(x))))
		}
		b.WriteByte('}')
	case []M:
		b.WriteByte('[')
		for j, m := range x {
			if j > 0 {
				b.WriteByte(',')
			}
			b.WriteString(avanceJSON(clave, m))
		}
		b.WriteByte(']')
	case []any:
		b.WriteByte('[')
		for j, m := range x {
			if j > 0 {
				b.WriteByte(',')
			}
			b.WriteString(avanceJSON(clave, m))
		}
		b.WriteByte(']')
	default:
		return JSON(v)
	}
	return b.String()
}

type avancePartidor struct {
	trozos []json.RawMessage
	actual strings.Builder
	clave  string
	peso   int
}

func (p *avancePartidor) cerrar() {
	if p.clave == "" {
		return
	}
	p.actual.WriteString("]}")
	p.trozos = append(p.trozos, json.RawMessage(p.actual.String()))
	p.actual.Reset()
	p.clave = ""
	p.peso = 2
}

func (p *avancePartidor) agregar(k string, v any) {
	const tope = 32 * 1024
	dato := avanceJSON(k, v)
	// Como partirDatos, reservar una coma por elemento y otra por lista.
	propio := len(dato) + 1
	extra := 0
	if p.clave != k {
		extra = len(k) + 6
	}
	if p.peso+propio+extra > tope {
		p.cerrar()
	}
	if p.clave != k {
		p.peso += len(k) + 6
		if p.clave != "" {
			p.actual.WriteString("],")
		} else {
			p.actual.WriteByte('{')
		}
		p.actual.WriteString(JSON(k) + ":[")
		p.clave = k
	} else {
		p.actual.WriteByte(',')
	}
	p.peso += propio
	if p.peso > tope {
		panic(fmt.Errorf("Mi avance: un solo elemento de «%s» pesa más que el tope de 32 KB por archivo", k))
	}
	p.actual.WriteString(dato)
}

var avanceRotulo = regexp.MustCompile(`(?i)^\s*(?:\*\*|_)?\s*(?:caso ficticio|caso inventado|fictional case|fictitious case|made-up case)\s*[.:]\s*(?:\*\*|_)?\s*`)

func SinRotulo(texto string) string { return avanceRotulo.ReplaceAllString(texto, "") }

func avanceDecision(i *Idioma, m, x M, id string) M {
	cl := Obj(x["detalle"])
	d := Obj(cl["decision"])
	if d == nil {
		return nil
	}
	for j, p := range Lista(cl["pasos"]) {
		if p["id"] != d["paso"] || p["tipo"] != "autoevaluacion" {
			continue
		}
		archivo := filepath.Join(S(cl["dir"]), S(p["archivo"]))
		if !caminosArchivo(archivo) {
			return nil
		}
		for _, q := range Lista(LeerEn(archivo, i.Codigo)["preguntas"]) {
			if q["id"] != d["pregunta"] || q["tipo"] != "opcion" {
				continue
			}
			opciones := []string{}
			for _, o := range Cadenas(q["opciones"]) {
				opciones = append(opciones, SinFormato(o))
			}
			return M{"ambito": m["ambito"], "clase": id, "id": "antes-" + S(q["id"]), "pregunta": q["id"], "enunciado": i.Motor.EnLinea(SinRotulo(S(q["enunciado"]))), "opciones": opciones, "correcta": N(q["correcta"]), "paso": j + 1, "materia": m["titulo"], "href": URL(i, S(m["carrera"]), "tramos", id)}
		}
	}
	return nil
}

func Trozos(d *Datos, i *Idioma) []json.RawMessage {
	p := avancePartidor{peso: 2}
	vistas, evaluadas, decididas := map[string]bool{}, map[string]bool{}, map[string]bool{}
	var evaluaciones, repasos, decisiones []M
	for _, m := range i.Materias {
		ambito := S(m["ambito"])
		for _, x := range Lista(m["clases"]) {
			if !Si(x["carpeta"]) {
				continue
			}
			id := S(m["id"]) + "/" + Dos(x["numero"])
			clave := ambito + " " + id
			if !vistas[clave] {
				a := M{"ambito": ambito, "clase": id}
				if ambito != m["carrera"] {
					a["antes"] = m["carrera"]
				}
				p.agregar("catalogo", a)
				vistas[clave] = true
			}
			if !decididas[clave] {
				if decision := avanceDecision(i, m, x, id); decision != nil {
					decisiones = append(decisiones, decision)
					decididas[clave] = true
				}
			}
		}
		clave := ambito + " " + S(m["id"])
		if ds := avancePruebas(m); !evaluadas[clave] && (Si(m["evaluacion"]) || len(ds) > 0) {
			evaluaciones = append(evaluaciones, M{"ambito": ambito, "materia": m["id"]})
			repasos = append(repasos, avanceRepaso(d, i, m, ds))
			evaluadas[clave] = true
		}
	}
	for _, e := range evaluaciones {
		p.agregar("evaluaciones", e)
	}
	// El catálogo sigue el orden del archivo; los enlaces, el del plan.
	clases := map[string]M{}
	var claves []string
	var planes [][]any
	for _, c := range i.Carreras {
		plan := PlanConAvance(i, c)
		if len(plan) == 0 {
			planes = append(planes, []any{c["id"]})
		}
		for _, m := range plan {
			planes = append(planes, []any{c["id"], m})
			profundas := avanceNumeros(m["profundizar"])
			for _, x := range Lista(m["clases"]) {
				clave := S(m["ambito"]) + " " + S(x["id"])
				href := S(m["href"]) + Dos(x["numero"]) + "/"
				cl := clases[clave]
				if cl == nil {
					cl = M{"titulo": x["titulo"], "materia": m["titulo"], "href": href}
					clases[clave] = cl
					claves = append(claves, clave)
				}
				if slices.Contains(profundas, N(x["numero"])) {
					caminos, _ := cl["caminos"].([][2]string)
					cl["caminos"] = append(caminos, [2]string{S(c["id"]), href})
				}
			}
		}
	}
	for _, k := range claves {
		p.agregar("clases", []any{k, clases[k]})
	}
	for _, x := range planes {
		p.agregar("planes", x)
	}
	for _, x := range repasos {
		p.agregar("repasos", x)
	}
	for _, x := range decisiones {
		p.agregar("decisiones", x)
	}
	p.cerrar()
	return p.trozos
}
