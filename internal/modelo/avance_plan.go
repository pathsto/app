package modelo

import (
	"cmp"
	"maps"
	"math"
	"os"
	"slices"
	"sync"
)

func avanceMapa(variable, archivo string) M {
	if ruta := os.Getenv(variable); ruta != "" {
		archivo = ruta
	}
	return caminosObjeto(archivo)
}

// Los cuatro registros son inmutables durante el armado.
var avanceHistoricos = sync.OnceValue(func() M {
	return M{"anteriores": avanceMapa("PROGRAMAS_HISTORICOS", "programas-historicos.json"),
		"terminados": avanceMapa("TRAMOS_TERMINADOS", "tramos-terminados.json"),
		"revertidas": avanceMapa("REVERSIONES", "reversiones.json"),
		"alcance":    caminosObjeto("evaluaciones-historicas.json")}
})

func avanceNumeros(v any) []int {
	r := []int{}
	switch a := v.(type) {
	case []int:
		return slices.Clone(a)
	case []any:
		for _, x := range a {
			r = append(r, N(x))
		}
	}
	return r
}

func avanceHistoria(p M, camino, id string, escrita, conRegla bool) {
	h := avanceHistoricos()
	clave := camino + "/" + id
	if a := Obj(h["anteriores"])[clave]; a != nil && conRegla {
		p["anteriores"] = a
	}
	if !escrita {
		return
	}
	var terminados, revertidas, antes []M
	for _, x := range Lista(Obj(h["terminados"])[clave]) {
		t := M{"armado": x["armado"], "clases": x["clases"], "programa": x["programa"]}
		antes = append(antes, x)
		despues := Obj(x["despues"])
		nuevos := M{}
		for k, v := range Obj(despues["clases"]) {
			pasos := slices.Clone(Cadenas(v))
			for _, a := range antes {
				prev := Obj(a["clases"])[k]
				if prev == nil && slices.Contains(avanceNumeros(a["programa"]), N(k)) {
					pasos = nil
					break
				}
				ya := Cadenas(prev)
				pasos = slices.DeleteFunc(pasos, func(s string) bool { return slices.Contains(ya, s) })
			}
			if len(pasos) > 0 {
				nuevos[k] = pasos
			}
		}
		if len(nuevos) > 0 {
			t["nuevos"] = nuevos
		}
		terminados = append(terminados, t)
		antes = append(antes, despues)
	}
	for _, a := range Lista(Obj(h["revertidas"])[camino]) {
		x := Obj(Obj(a["tramos"])[id])
		if x == nil {
			continue
		}
		t := M{"armado": a["armado"], "clases": x["clases"]}
		if Si(x["evaluacion"]) {
			t["optativas"] = x["optativas"]
			t["evaluacion"] = x["evaluacion"]
			revertidas = append(revertidas, t)
		} else {
			t["programa"] = x["programa"]
			terminados = append(terminados, t)
		}
	}
	if len(terminados) > 0 {
		p["terminados"] = terminados
	}
	if len(revertidas) > 0 {
		p["revertidas"] = revertidas
	}
}

func avanceOrden(c M) []M {
	ms := slices.Clone(Lista(c["materias"]))
	numero := func(x M) int {
		if x["numero"] == nil {
			return math.MaxInt
		}
		return N(x["numero"])
	}
	slices.SortStableFunc(ms, func(a, b M) int {
		return cmp.Or(cmp.Compare(N(a["paso"]), N(b["paso"])), cmp.Compare(numero(a), numero(b)))
	})
	return ms
}

func avancePruebas(m M) []M {
	var ds []M
	for _, d := range Lista(m["desafios"]) {
		if Si(d["carpeta"]) && !ConAsistente(Obj(d["detalle"])) {
			ds = append(ds, d)
		}
	}
	return ds
}

func avanceClases(p, m M, titulos bool) {
	clases := Lista(m["clases"])
	p["clasesEnPrograma"] = len(clases)
	publicadas := []M{}
	var profundas []int
	for _, x := range clases {
		if x["nivel"] == "profundizar" {
			profundas = append(profundas, N(x["numero"]))
		}
		if !Si(x["carpeta"]) {
			continue
		}
		cl := M{"id": S(m["id"]) + "/" + Dos(x["numero"]), "numero": x["numero"], "pasos": len(Lista(Obj(x["detalle"])["pasos"]))}
		if titulos {
			cl["titulo"] = x["titulo"]
		}
		publicadas = append(publicadas, cl)
	}
	p["clases"] = publicadas
	if len(profundas) > 0 {
		p["profundizar"] = profundas
	}
}

func PlanConAvance(i *Idioma, c M) []M {
	camino := S(c["id"])
	escritas := map[string]M{}
	for _, m := range i.Materias {
		if m["carrera"] == camino {
			escritas[S(m["id"])] = m
		}
	}
	orden := avanceOrden(c)
	ids := map[string]bool{}
	for _, m := range orden {
		ids[S(m["id"])] = true
	}
	plan := []M{}
	for _, m := range orden {
		id := S(m["id"])
		e := escritas[id]
		requiere := []string{}
		for _, r := range Cadenas(m["requiere"]) {
			if ids[r] && r != id {
				requiere = append(requiere, r)
			}
		}
		p := M{"id": id, "titulo": m["titulo"], "paso": m["paso"], "requiere": requiere}
		if e != nil {
			p["href"] = URL(i, camino, "tramos", id)
			p["ambito"] = e["ambito"]
			if regla := avanceRegla(e); regla != nil {
				p["evaluacion"] = regla
			}
			var ds []int
			for _, d := range avancePruebas(e) {
				ds = append(ds, N(d["numero"]))
			}
			if len(ds) > 0 {
				p["desafios"] = ds
			}
		} else {
			p["href"] = URL(i, camino, "correlatividades") + "#materia-" + id
		}
		avanceClases(p, e, true)
		if Si(c["conNiveles"]) {
			p["conNiveles"] = true
		}
		if Si(m["con_niveles"]) {
			p["noFrena"] = true
		}
		avanceHistoria(p, camino, id, e != nil, true)
		plan = append(plan, p)
	}
	return plan
}

func TerminadosDe(i *Idioma, materia M, todas bool) []M {
	res := []M{}
	for _, m := range i.Materias {
		if m["id"] != materia["id"] || m["ambito"] != materia["ambito"] {
			continue
		}
		regla := avanceRegla(m)
		usa := Si(regla["verdaderoFalso"]) || len(Lista(regla["pares"])) > 0
		p := M{"camino": m["carrera"], "id": m["id"], "ambito": m["ambito"]}
		avanceHistoria(p, S(m["carrera"]), S(m["id"]), true, usa)
		if usa {
			if !todas && len(avanceNumeros(regla["clases"])) == 0 && p["anteriores"] == nil {
				continue
			}
			p["evaluacion"] = regla
		}
		avanceClases(p, m, false)
		res = append(res, p)
	}
	return res
}

func avancePosiciones(pos M, exige bool) M {
	r := maps.Clone(pos)
	versiones := []M{}
	for _, v := range Lista(pos["versiones"]) {
		x := maps.Clone(v)
		delete(x, "entero")
		if v["clases"] != nil && !exige && Si(v["entero"]) {
			x["cubria"] = v["clases"]
			delete(x, "clases")
		}
		versiones = append(versiones, x)
	}
	r["versiones"] = versiones
	return r
}
