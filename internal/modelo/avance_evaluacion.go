package modelo

import (
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/textos"
)

var (
	avanceH2      = regexp.MustCompile(`^##\s+(.+?)\s*#*\s*$`)
	avanceCasilla = regexp.MustCompile(`^\s{0,3}[-*+] \[[ xX]\] `)
	avanceNumero  = regexp.MustCompile(`^\s*\d+[.)]\s*`)
	avanceMarca   = regexp.MustCompile(`\s*·\s*([^·]+?)\s*$`)
	avanceFormato = strings.NewReplacer("*", "", "_", "", "\x60", "")
)

func avanceDir(m M) string { return filepath.Join(S(m["dir"]), S(Obj(m["evaluacion"])["carpeta"])) }

// La primera lista de cada sección es «logrado» y las siguientes «destacado».
// Las casillas conservan su índice global, incluso antes del primer título.
func avanceLista(md string) ([]M, []string) {
	criterios, titulos := []M{}, []string{}
	titulo := ""
	codigo, enLista := false, false
	n, grupo := 0, -1
	var actual M
	for _, linea := range strings.Split(strings.ReplaceAll(md, "\r", ""), "\n") {
		limpia := strings.TrimSpace(linea)
		if strings.HasPrefix(limpia, "\x60\x60\x60") || strings.HasPrefix(limpia, "~~~") {
			codigo = !codigo
			enLista = false
			continue
		}
		if codigo {
			continue
		}
		if h := avanceH2.FindStringSubmatch(linea); h != nil {
			titulo = strings.TrimSpace(h[1])
			actual = nil
			grupo = -1
			enLista = false
		} else if avanceCasilla.MatchString(linea) {
			if !enLista {
				grupo++
			}
			enLista = true
			if titulo != "" {
				if actual == nil {
					actual = M{"logrado": []int{}, "destacado": []int{}}
					criterios = append(criterios, actual)
					titulos = append(titulos, titulo)
				}
				k := "logrado"
				if grupo > 0 {
					k = "destacado"
				}
				actual[k] = append(actual[k].([]int), n)
			}
			n++
		} else if limpia != "" && linea[0] != ' ' && linea[0] != '\t' {
			enLista = false
		}
	}
	return criterios, titulos
}

func avanceCriterios(m M, idioma string) ([]M, []string) {
	archivo := S(Obj(m["evaluacion"])["lista"])
	if archivo == "" {
		return []M{}, []string{}
	}
	md, _ := LeerMd(avanceDir(m), archivo, idioma)
	return avanceLista(md)
}

func avanceFuera(m M, cubiertas []int, titulos []string) []int {
	publicadas := []int{}
	for _, x := range Lista(m["clases"]) {
		n := N(x["numero"])
		if Si(x["carpeta"]) && slices.Contains(cubiertas, n) {
			publicadas = append(publicadas, n)
		}
	}
	if len(publicadas) == 0 || len(publicadas) == len(cubiertas) {
		return nil
	}
	normal := func(t string) string {
		t = avanceNumero.ReplaceAllString(avanceFormato.Replace(t), "")
		return strings.ToLower(strings.TrimSpace(avanceMarca.ReplaceAllString(t, "")))
	}
	ev := Obj(m["evaluacion"])
	if Si(m["archivo"]) {
		ev = Obj(LeerEn(filepath.Join(S(m["dir"]), S(m["archivo"])), caminosOriginal)["evaluacion"])
	}
	dados := map[string]bool{}
	for _, c := range Lista(Obj(ev["verdadero_falso"])["criterios"]) {
		ns := avanceNumeros(c["clases"])
		if len(ns) > 0 && !slices.ContainsFunc(ns, func(n int) bool { return !slices.Contains(publicadas, n) }) {
			dados[normal(S(c["nombre"]))] = true
		}
	}
	var fuera []int
	for j, t := range titulos {
		if !dados[normal(t)] {
			fuera = append(fuera, j)
		}
	}
	return fuera
}

func avanceRegla(i *Idioma, m M) M {
	ev := Obj(m["evaluacion"])
	if ev == nil {
		return nil
	}
	criterios, titulos := avanceCriterios(m, caminosOriginal)
	esenciales := []int{}
	if ev["lista"] != nil && ev["esenciales"] != nil {
		for _, n := range avanceNumeros(ev["esenciales"]) {
			if n <= len(criterios) {
				esenciales = append(esenciales, n-1)
			}
		}
	} else {
		for j := range criterios {
			esenciales = append(esenciales, j)
		}
	}
	pares := Lista(Obj(ev["casos"])["pares"])
	if pares == nil {
		pares = []M{}
	}
	r := M{"verdaderoFalso": Si(ev["verdadero_falso"]), "pares": pares, "criterios": criterios, "esenciales": esenciales}
	exige := Si(Obj(i.Historicos["alcance"])[S(m["ambito"])+"/"+S(m["id"])])
	todas := []int{}
	for _, c := range Lista(m["clases"]) {
		todas = append(todas, N(c["numero"]))
	}
	tramo := avanceNumeros(ev["clases"])
	slices.Sort(tramo)
	tramo = slices.Compact(tramo)
	if len(tramo) > 0 && (exige || slices.ContainsFunc(todas, func(n int) bool { return !slices.Contains(tramo, n) })) {
		r["clases"] = tramo
	} else {
		r["todas"] = todas
	}
	if len(tramo) == 0 {
		tramo = todas
	}
	if fuera := avanceFuera(m, tramo, titulos); len(fuera) > 0 {
		r["fuera"] = fuera
	}
	if pos := Obj(ev["lista_posiciones"]); pos != nil {
		r["posiciones"] = avancePosiciones(pos, exige)
	}
	return r
}

func avanceTitulos(m M, idioma string, marcas []string) []string {
	_, ts := avanceCriterios(m, caminosOriginal)
	if _, trad := avanceCriterios(m, idioma); len(trad) == len(ts) {
		ts = trad
	}
	for j, t := range ts {
		if marca := avanceMarca.FindStringSubmatch(t); marca != nil && slices.Contains(marcas, strings.ToLower(marca[1])) {
			t = strings.TrimSuffix(t, marca[0])
		}
		ts[j] = strings.TrimSpace(avanceFormato.Replace(t))
	}
	return ts
}

func avanceMarcas(d *Datos) []string {
	var marcas []string
	for _, codigo := range []string{"es", "en"} {
		var t *textos.T
		if i := d.PorIdioma[codigo]; i != nil {
			t = i.T
		}
		if t == nil {
			t = textos.Traductor(codigo)
		}
		marcas = append(marcas, strings.ToLower(t.T("evaluarte.lista.esencial")))
	}
	return marcas
}

func avanceVF(i *Idioma, m, vf M, href string) M {
	minimo := vf["minimo_por_criterio"]
	if minimo == nil {
		minimo = 1
	}
	clases := map[int]M{}
	cuentan := map[int]bool{}
	for _, x := range Lista(m["clases"]) {
		n := N(x["numero"])
		clases[n] = x
		if x["nivel"] != "profundizar" {
			cuentan[n] = true
		}
	}
	declarados := slices.Clone(Lista(vf["criterios"]))
	vistos := map[string]bool{}
	for _, c := range declarados {
		vistos[S(c["prefijo"])] = true
	}
	banco := LeerEn(filepath.Join(avanceDir(m), S(vf["archivo"])), i.Codigo)
	for _, q := range Lista(banco["preguntas"]) {
		n := N(q["clase"])
		if Si(m["conNiveles"]) && (q["nivel"] == "profundizar" || clases[n] == nil || len(cuentan) > 0 && !cuentan[n]) {
			continue
		}
		pref := S(q["id"])
		if j := strings.LastIndexByte(pref, '-'); j >= 0 && j < len(pref)-1 {
			pref = pref[:j]
		}
		if !vistos[pref] {
			declarados = append(declarados, M{"prefijo": pref})
			vistos[pref] = true
		}
	}
	criterios := []M{}
	for _, c := range declarados {
		repasar := []M{}
		for _, n := range avanceNumeros(c["clases"]) {
			x := clases[n]
			if x == nil {
				continue
			}
			r := M{"texto": i.T.T("vf.clase", M{"n": n, "titulo": x["titulo"]})}
			if Si(x["carpeta"]) {
				r["href"] = href + Dos(n) + "/"
			}
			repasar = append(repasar, r)
		}
		nombre := c["nombre"]
		if nombre == nil {
			nombre = c["prefijo"]
		}
		criterios = append(criterios, M{"nombre": nombre, "prefijo": c["prefijo"], "repasar": repasar})
	}
	return M{"href": href + "evaluacion/", "minimoPorCriterio": minimo, "criterios": criterios}
}

func avanceRepaso(d *Datos, i *Idioma, m M, desafios []M) M {
	href := URL(i, S(m["carrera"]), "tramos", S(m["id"]))
	p := M{"ambito": m["ambito"], "materia": m["id"], "titulo": m["titulo"], "href": href, "evaluarte": href + "evaluarte/"}
	if vf := Obj(Obj(m["evaluacion"])["verdadero_falso"]); vf != nil {
		p["vf"] = avanceVF(i, m, vf, href)
	}
	if r := avanceRegla(i, m); r != nil {
		p["regla"] = r
		if pares := Lista(r["pares"]); len(pares) > 0 {
			ids := []string{}
			for _, par := range pares {
				ids = append(ids, S(par["caso"]), S(par["variante"]))
			}
			p["casos"] = M{"criterios": avanceTitulos(m, i.Codigo, avanceMarcas(d)), "ids": ids}
		}
	}
	ds := []M{}
	for _, x := range desafios {
		ds = append(ds, M{"numero": x["numero"], "titulo": x["titulo"], "href": href + "desafios/" + Dos(x["numero"]) + "/"})
	}
	p["desafios"] = ds
	return p
}
