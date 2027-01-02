package textos

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"reflect"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

func TestCargarYAcerca(t *testing.T) {
	cat, err := Default()
	if err != nil {
		t.Fatal(err)
	}
	idiomas := cat.Idiomas()
	slices.Sort(idiomas)
	if !slices.Contains(idiomas, "es") || !slices.Contains(idiomas, "en") {
		t.Fatalf("faltan idiomas esperados: %v", idiomas)
	}

	esDoc, ok := cat.Acerca("es")
	if !ok || esDoc.Titulo != "Cómo funciona Paths To" || !strings.Contains(esDoc.Cuerpo, "## Cómo se estudia") {
		t.Fatalf("acerca/es.md inesperado: %+v", esDoc)
	}
	enDoc, ok := cat.Acerca("en")
	if !ok || enDoc.Titulo != "How Paths To works" || !strings.Contains(enDoc.Cuerpo, "## How you study") {
		t.Fatalf("acerca/en.md inesperado: %+v", enDoc)
	}
	// Respaldo al castellano cuando falta un idioma.
	fbDoc, ok := cat.Acerca("fr")
	if !ok || fbDoc.Idioma != "es" || fbDoc.Titulo != esDoc.Titulo {
		t.Fatalf("respaldo de acerca inesperado: %+v", fbDoc)
	}
}

func TestDesdeFSEmbebido(t *testing.T) {
	fsys := fstest.MapFS{
		"es.json":      {Data: []byte(`{"terminos":{"tramo":"tramo"},"hola":"Hola {nombre}","items":["a","b"]}`)},
		"en.json":      {Data: []byte(`{"terminos":{"tramo":"stage"},"hola":"Hello {nombre}","tr":"{{Tramo}}"}`)},
		"acerca/es.md": {Data: []byte("---\ntitle: Acerca\ndescription: Desc\n---\n\nCuerpo ES\n")},
	}
	cat, err := DesdeFS(fsys)
	if err != nil {
		t.Fatal(err)
	}
	en := cat.Traductor("en")
	if got := en.T("hola", Vars{"nombre": "Ada"}); got != "Hello Ada" {
		t.Fatalf("got %q", got)
	}
	if got := en.T("tr"); got != "Stage" {
		t.Fatalf("got %q", got)
	}
	// Clave faltante en en.json usa respaldo es.json.
	items, err := en.Lista("items")
	if err != nil || !reflect.DeepEqual(items, []string{"a", "b"}) {
		t.Fatalf("lista respaldo: %v %v", items, err)
	}
	doc, ok := cat.Acerca("en")
	if !ok || doc.Titulo != "Acerca" || strings.TrimSpace(doc.Cuerpo) != "Cuerpo ES" {
		t.Fatalf("acerca desde FS: %+v", doc)
	}
}

func TestTraductorClavesFaltantesYErrores(t *testing.T) {
	es := Traductor("es")
	if es.Hay("no.existe.esta.clave") {
		t.Fatal("Hay devolvió true para clave inexistente")
	}
	if _, err := es.Texto("no.existe.esta.clave"); !errors.Is(err, ErrFaltaTexto) || err.Error() != "falta el texto no.existe.esta.clave" {
		t.Fatalf("error esperado para clave faltante, obtuve: %v", err)
	}
	if _, err := es.Lista("portada.titulo"); !errors.Is(err, ErrFaltaLista) || err.Error() != "falta la lista portada.titulo" {
		t.Fatalf("error esperado para no-lista, obtuve: %v", err)
	}
	conLista := CrearTraductor("en", Arbol{"a": Arbol{"b": []any{"uno", "dos"}}}, Arbol{"c": []any{"tres"}})
	if _, err := conLista.Texto("a.b"); !errors.Is(err, ErrEsLista) || err.Error() != "a.b es una lista" {
		t.Fatalf("error esperado para lista como texto, obtuve: %v", err)
	}
	if got, err := conLista.Lista("c"); err != nil || !reflect.DeepEqual(got, []string{"tres"}) {
		t.Fatalf("lista respaldo: %v %v", got, err)
	}
	// T() hace panic ante clave faltante (paridad con throw en JS).
	func() {
		defer func() {
			if r := recover(); r == nil {
				t.Fatal("se esperaba panic en T() ante clave faltante")
			}
		}()
		_ = es.T("no.existe.nunca")
	}()
	// Variable no provista queda literal.
	if got := es.T("portada.primeraClase"); got != "Primera clase de {tema}" {
		t.Fatalf("variable sin valor: %q", got)
	}
}

func TestTerminosYFormas(t *testing.T) {
	tr := CrearTraductor("en", Arbol{
		"terminos": Arbol{"tramo": "unit"},
		"a":        "{{Tramo}} by {{tramo}} and {{desconocido}}",
		"n":        Arbol{"one": "1 {{tramo}}", "other": "{n} {{tramo}}s"},
	}, nil)
	if got := tr.T("a"); got != "Unit by unit and {{desconocido}}" {
		t.Fatalf("got %q", got)
	}
	formas, err := tr.Formas("n")
	if err != nil {
		t.Fatal(err)
	}
	want := Plural{"one": "1 unit", "other": "{n} units"}
	if !reflect.DeepEqual(formas, want) {
		t.Fatalf("formas=%v, want=%v", formas, want)
	}
	formasSimple, err := tr.Formas("a")
	if err != nil || formasSimple["other"] != "Unit by unit and {{desconocido}}" {
		t.Fatalf("formasSimple=%v err=%v", formasSimple, err)
	}
}

func TestOpcionesCitadasYEnLista(t *testing.T) {
	es := Traductor("es")
	en := Traductor("en")

	if got := es.T("desafio.asistente.preguntas.respuesta", Vars{"opcion": "Dejo el cambio."}); got != "La respuesta es «Dejo el cambio.»" {
		t.Fatalf("es con punto: %q", got)
	}
	if got := es.T("desafio.asistente.preguntas.respuesta", Vars{"opcion": "¿Qué hago?"}); got != "La respuesta es «¿Qué hago?»." {
		t.Fatalf("es con signo: %q", got)
	}
	if got := es.T("desafio.asistente.preguntas.respuesta", Vars{"opcion": "Lo dejo..."}); got != "La respuesta es «Lo dejo...»." {
		t.Fatalf("es con suspensivos: %q", got)
	}
	if got := en.T("desafio.asistente.preguntas.respuesta", Vars{"opcion": "What do I do?"}); got != "The answer is “What do I do?”" {
		t.Fatalf("en con signo: %q", got)
	}
	if got := en.T("desafio.asistente.preguntas.respuesta", Vars{"opcion": "Three"}); got != "The answer is “Three”." {
		t.Fatalf("en sin cierre: %q", got)
	}

	if got := EnLista("es", []string{"a", "b", "c"}); got != "a, b y c" {
		t.Fatalf("EnLista es: %q", got)
	}
	if got := EnLista("es", []string{"a", "historia"}); got != "a e historia" {
		t.Fatalf("EnLista es e: %q", got)
	}
	if got := EnLista("es", []string{"a", "hierro"}); got != "a y hierro" {
		t.Fatalf("EnLista es hie: %q", got)
	}
	if got := EnLista("en", []string{"a", "b", "c"}); got != "a, b, and c" {
		t.Fatalf("EnLista en: %q", got)
	}
	if got := EnLista("pt", []string{"A", "B"}); got != "A e B" {
		t.Fatalf("EnLista pt 2: %q", got)
	}
	if got := EnLista("pt", []string{"A", "B", "C"}); got != "A, B e C" {
		t.Fatalf("EnLista pt 3: %q", got)
	}
}

func TestParidadConTypeScript(t *testing.T) {
	t.Chdir("../..")
	if _, err := os.Stat("node_modules"); os.IsNotExist(err) {
		t.Skip("paridad con Node requiere npm ci")
	}

	cat, err := Cargar("site/src/textos")
	if err != nil {
		t.Fatal(err)
	}
	tEs := cat.Traductor("es")
	tEn := cat.Traductor("en")
	tPt := cat.Traductor("pt")

	type casoTrad struct {
		Idioma string `json:"idioma"`
		Clave  string `json:"clave"`
		Vars   Vars   `json:"vars,omitempty"`
	}
	type casoLista struct {
		Idioma string `json:"idioma"`
		Clave  string `json:"clave"`
	}
	type casoEnLista struct {
		Idioma string   `json:"idioma"`
		Items  []string `json:"items"`
	}
	type casoQuedan struct {
		Idioma string  `json:"idioma"`
		Min    float64 `json:"min"`
		Total  int     `json:"total"`
	}
	type casoMin struct {
		Idioma string `json:"idioma"`
		Min    int    `json:"min"`
	}

	// Recorrer TODAS las claves reales de es.json y en.json.
	var clavesTexto, clavesLista []string
	clavesVistas := map[string]bool{}
	for _, tr := range []*T{tEs, tEn} {
		for k, e := range tr.propio {
			if clavesVistas[k] {
				continue
			}
			clavesVistas[k] = true
			if e.esList {
				clavesLista = append(clavesLista, k)
			} else {
				clavesTexto = append(clavesTexto, k)
			}
		}
	}
	slices.Sort(clavesTexto)
	slices.Sort(clavesLista)

	var casosTrad []casoTrad
	for _, idioma := range []string{"es", "en", "pt"} {
		for _, k := range clavesTexto {
			tr := tEs
			if idioma == "en" {
				tr = tEn
			} else if idioma == "pt" {
				tr = tPt
			}
			ent, _ := tr.buscar(k)
			if ent.esPlur {
				for _, n := range []int{0, 1, 2, 5, 1000000} {
					casosTrad = append(casosTrad, casoTrad{Idioma: idioma, Clave: k, Vars: Vars{"n": n, "min": 7, "t": "5 min", "total": 10}})
				}
			} else {
				casosTrad = append(casosTrad, casoTrad{Idioma: idioma, Clave: k, Vars: Vars{"tema": "Redes", "clase": "Contar", "n": 3, "min": 12}})
			}
		}
	}
	// Casos de citas con opciones (es y en) + claves inexistentes.
	for _, op := range []string{"Dejo el cambio.", "Dice «Listo.»", `Dice "Listo."`, "Dice &quot;Listo.&quot;", "<strong>Lo dejo.</strong>", "Listo. ", "¿Qué hago?", "¡Lo dejo!", "Lo dejo…", "Lo dejo...", "Tres", "1.5", "a.b", "<code>ls</code>"} {
		for _, idioma := range []string{"es", "en"} {
			casosTrad = append(casosTrad,
				casoTrad{Idioma: idioma, Clave: "desafio.asistente.preguntas.respuesta", Vars: Vars{"opcion": op}},
				casoTrad{Idioma: idioma, Clave: "vf.mal", Vars: Vars{"correcta": op}},
			)
		}
	}
	casosTrad = append(casosTrad,
		casoTrad{Idioma: "es", Clave: "no.existe"},
		casoTrad{Idioma: "en", Clave: "no.existe"},
	)

	var casosLista []casoLista
	for _, idioma := range []string{"es", "en", "pt"} {
		for _, k := range clavesLista {
			casosLista = append(casosLista, casoLista{Idioma: idioma, Clave: k})
		}
		casosLista = append(casosLista, casoLista{Idioma: idioma, Clave: "portada.titulo"}, casoLista{Idioma: idioma, Clave: "no.existe"})
	}

	casosEnLista := []casoEnLista{
		{"es", []string{}},
		{"es", []string{"uno"}},
		{"es", []string{"uno", "dos"}},
		{"es", []string{"uno", "dos", "tres"}},
		{"es", []string{"a", "isla"}},
		{"es", []string{"a", "historia"}},
		{"es", []string{"a", "hielo"}},
		{"es", []string{"a", "hiato"}},
		{"es", []string{"a", "índice"}},
		{"es", []string{"a", "b", "I"}},
		{"en", []string{}},
		{"en", []string{"one"}},
		{"en", []string{"one", "two"}},
		{"en", []string{"one", "two", "three"}},
		{"pt", []string{}},
		{"pt", []string{"A"}},
		{"pt", []string{"A", "B"}},
		{"pt", []string{"A", "B", "C"}},
		{"pt", []string{"A", "B", "C", "D"}},
	}

	durs := []float64{0, 0.4, 1, 4, 7, 9.5, 10, 12, 13, 45, 55, 58, 60, 61, 63, 75, 90, 120, 160, 205, 283, 301}
	var casosQuedan []casoQuedan
	var casosQuedanLect []casoMin
	var casosAlrededor []casoMin
	for _, idioma := range []string{"es", "en"} {
		for _, m := range []int{1, 4, 8, 12, 13, 45, 55, 57, 58, 60, 61, 62, 63, 70, 74, 75, 85, 90, 100, 105, 120, 150, 205, 207, 250, 277, 293, 629} {
			casosQuedan = append(casosQuedan, casoQuedan{idioma, float64(m), 240}, casoQuedan{idioma, float64(m + 4), m})
			casosQuedanLect = append(casosQuedanLect, casoMin{idioma, m})
			casosAlrededor = append(casosAlrededor, casoMin{idioma, m})
		}
	}
	titulosPaso := []string{
		"Sin mirar · 3 min",
		"Monedas y sellos · 165 minutos",
		"Dos usos · sin apuntes, 3 min",
		"Sin apuntes (5 min)",
		"Chequeo 1 · De memoria",
		"Paso 3 · 10 minas",
	}
	mds := []string{
		"# Decidir qué pérdida atender primero (7 min)\n\nTexto.\n",
		"# ¿De qué depende tu inventario?\n\n## 1. Ubicá doce activos (40 min)\n\n## 2. Estimá el impacto (20 min)\n",
		"# Sin tiempo\n## Tampoco",
		"sin título",
	}

	payload := map[string]any{
		"traducciones":  casosTrad,
		"listas":        casosLista,
		"enListas":      casosEnLista,
		"duracion":      durs,
		"quedan":        casosQuedan,
		"quedanLectura": casosQuedanLect,
		"alrededor":     casosAlrededor,
		"titulosPaso":   titulosPaso,
		"mds":           mds,
	}
	inBytes, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}

	cmd := exec.Command("node", "--experimental-strip-types", "internal/textos/paridad.mjs")
	cmd.Stdin = bytes.NewReader(inBytes)
	cmd.Stderr = os.Stderr
	outBytes, err := cmd.Output()
	if err != nil {
		t.Fatalf("node paridad.mjs falló: %v", err)
	}

	var want struct {
		Traducciones []struct {
			Valor string `json:"valor"`
			Error string `json:"error"`
		} `json:"traducciones"`
		Listas []struct {
			Valor []string `json:"valor"`
			Error string   `json:"error"`
		} `json:"listas"`
		EnListas   []string `json:"enListas"`
		Duraciones struct {
			Duracion         []string `json:"duracion"`
			Aprox            []string `json:"aprox"`
			Redondear        []int    `json:"redondear"`
			Quedan           []string `json:"quedan"`
			QuedanDeLectura  []string `json:"quedanDeLectura"`
			Alrededor        []string `json:"alrededor"`
			AlrededorDeClase []string `json:"alrededorDeClase"`
			MinutosTitulo    []struct {
				Titulo  string `json:"titulo"`
				Minutos *int   `json:"minutos"`
			} `json:"minutosTitulo"`
			TituloMd  []*string `json:"tituloMd"`
			MinutosMd []*int    `json:"minutosMd"`
		} `json:"duraciones"`
		MS float64 `json:"ms"`
	}
	if err := json.Unmarshal(outBytes, &want); err != nil {
		t.Fatal(err)
	}

	// Medir ejecución equivalente en Go.
	inicioGo := time.Now()
	trPor := map[string]*T{"es": tEs, "en": tEn, "pt": tPt}
	divergencias := 0

	for i, c := range casosTrad {
		got, err := trPor[c.Idioma].Texto(c.Clave, c.Vars)
		w := want.Traducciones[i]
		if w.Error != "" {
			if err == nil || err.Error() != w.Error {
				divergencias++
				t.Errorf("trad[%s:%s]: err Go=%v, JS=%q", c.Idioma, c.Clave, err, w.Error)
			}
			continue
		}
		if err != nil || got != w.Valor {
			divergencias++
			t.Errorf("trad[%s:%s vars=%v]: Go=%q (err=%v), JS=%q", c.Idioma, c.Clave, c.Vars, got, err, w.Valor)
		}
	}

	for i, c := range casosLista {
		got, err := trPor[c.Idioma].Lista(c.Clave)
		w := want.Listas[i]
		if w.Error != "" {
			if err == nil || err.Error() != w.Error {
				divergencias++
				t.Errorf("lista[%s:%s]: err Go=%v, JS=%q", c.Idioma, c.Clave, err, w.Error)
			}
			continue
		}
		if err != nil || !reflect.DeepEqual(got, w.Valor) {
			divergencias++
			t.Errorf("lista[%s:%s]: Go=%v (err=%v), JS=%v", c.Idioma, c.Clave, got, err, w.Valor)
		}
	}

	for i, c := range casosEnLista {
		if got := EnLista(c.Idioma, c.Items); got != want.EnListas[i] {
			divergencias++
			t.Errorf("enLista[%s %v]: Go=%q, JS=%q", c.Idioma, c.Items, got, want.EnListas[i])
		}
	}

	for i, m := range durs {
		if got := Duracion(m); got != want.Duraciones.Duracion[i] {
			divergencias++
			t.Errorf("duracion(%v): Go=%q, JS=%q", m, got, want.Duraciones.Duracion[i])
		}
		if got := Aprox(m); got != want.Duraciones.Aprox[i] {
			divergencias++
			t.Errorf("aprox(%v): Go=%q, JS=%q", m, got, want.Duraciones.Aprox[i])
		}
		if got := Redondear(m); got != want.Duraciones.Redondear[i] {
			divergencias++
			t.Errorf("redondear(%v): Go=%d, JS=%d", m, got, want.Duraciones.Redondear[i])
		}
	}
	for i, c := range casosQuedan {
		if got := Quedan(c.Min, c.Total, trPor[c.Idioma]); got != want.Duraciones.Quedan[i] {
			divergencias++
			t.Errorf("quedan(%s, %v, %d): Go=%q, JS=%q", c.Idioma, c.Min, c.Total, got, want.Duraciones.Quedan[i])
		}
	}
	for i, c := range casosQuedanLect {
		if got := QuedanDeLectura(float64(c.Min), trPor[c.Idioma]); got != want.Duraciones.QuedanDeLectura[i] {
			divergencias++
			t.Errorf("quedanDeLectura(%s, %d): Go=%q, JS=%q", c.Idioma, c.Min, got, want.Duraciones.QuedanDeLectura[i])
		}
	}
	for i, c := range casosAlrededor {
		if got := Alrededor(c.Min, trPor[c.Idioma]); got != want.Duraciones.Alrededor[i] {
			divergencias++
			t.Errorf("alrededor(%s, %d): Go=%q, JS=%q", c.Idioma, c.Min, got, want.Duraciones.Alrededor[i])
		}
		if got := AlrededorDeClase(c.Min, trPor[c.Idioma]); got != want.Duraciones.AlrededorDeClase[i] {
			divergencias++
			t.Errorf("alrededorDeClase(%s, %d): Go=%q, JS=%q", c.Idioma, c.Min, got, want.Duraciones.AlrededorDeClase[i])
		}
	}
	for i, s := range titulosPaso {
		tit, min, ok := MinutosTitulo(s)
		w := want.Duraciones.MinutosTitulo[i]
		if tit != w.Titulo || (ok != (w.Minutos != nil)) || (ok && min != *w.Minutos) {
			divergencias++
			t.Errorf("minutosTitulo(%q): Go=(%q,%d,%v), JS=%+v", s, tit, min, ok, w)
		}
	}
	for i, s := range mds {
		tit, okT := TituloMd(s)
		wT := want.Duraciones.TituloMd[i]
		if okT != (wT != nil) || (okT && tit != *wT) {
			divergencias++
			t.Errorf("tituloMd[%d]: Go=(%q,%v), JS=%v", i, tit, okT, wT)
		}
		min, okM := MinutosMd(s)
		wM := want.Duraciones.MinutosMd[i]
		if okM != (wM != nil) || (okM && min != *wM) {
			divergencias++
			t.Errorf("minutosMd[%d]: Go=(%d,%v), JS=%v", i, min, okM, wM)
		}
	}

	msGo := float64(time.Since(inicioGo).Microseconds()) / 1000.0
	t.Logf("Paridad textos: %d traducciones, %d listas, %d enLista, %d duraciones | 0 divergencias=%v | Go=%.2f ms vs Node=%.2f ms",
		len(casosTrad), len(casosLista), len(casosEnLista), len(casosQuedan)+len(casosAlrededor)*2, divergencias == 0, msGo, want.MS)
}
