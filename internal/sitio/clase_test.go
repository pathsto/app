package sitio

import (
	"path/filepath"
	"testing"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

func TestClaseRecorridoEjemplo(t *testing.T) {
	dir := filepath.Join("..", "..", "tools", "ejemplo", "tramos", "contar")
	cl := modelo.LeerEn(filepath.Join(dir, "clases", "01-contar-renglones", "clase.json"), "es")
	cl["dir"] = filepath.Join(dir, "clases", "01-contar-renglones")
	fichas := map[string]M{}
	for _, r := range lista(modelo.LeerEn(filepath.Join(dir, "recursos.json"), "es")["recursos"]) {
		fichas[s(r["id"])] = r
	}
	c := &contexto{i: &modelo.Idioma{Motor: md.Nuevo(nil), Codigo: "es", T: textos.Traductor("es")}}
	pasos := c.claseRecorrido(cl, fichas)
	tiempos := []int{1, 1, 6, 4, 2, 1, 2}
	if len(pasos) != len(tiempos) {
		t.Fatalf("pasos: %d", len(pasos))
	}
	for j, x := range pasos {
		if x.minutos != tiempos[j] {
			t.Errorf("paso %d: %d minutos", j, x.minutos)
		}
	}
	if pos, id, _ := c.claseDecision(cl, pasos); pos != 1 || id != "opcion-uno" {
		t.Errorf("decisión: %d %s", pos, id)
	}
	ficha := c.vFichaRecurso(M{"ficha": fichas["video-ficticio"], "completa": true})
	if partes := obj(ficha["v"])["partesJoin"]; partes != "Autoría ficticia · video · en español · subtítulos en español e inglés · 6 min" {
		t.Errorf("ficha: %v", partes)
	}
	for archivo, altos := range map[string][2]float64{"solucion-practica.md": {6.4, 7.4}, "error-solucion.md": {5.4, 5.4}} {
		texto, _ := modelo.LeerMd(s(cl["dir"]), archivo, "es")
		html := md.HTML(texto, md.OpcionesClase{})
		if valor := [2]float64{claseAlto(html, 74), claseAlto(html, 40)}; valor != altos {
			t.Errorf("%s: %v", archivo, valor)
		}
	}
}

func TestClaseTramosVideo(t *testing.T) {
	for _, caso := range []struct {
		desde, hasta, idioma, texto string
		entero                      bool
	}{
		{"1:10", "2:32", "en", "watch from 1:10 to 2:32", false},
		{"1:10", "", "es", "mirá desde 1:10", false},
		{"", "3:59", "es", "mirá los primeros 3:59", false},
		{"", "4:00", "es", "dura 4:00", true},
	} {
		texto, entero := claseTramo(M{"desde": caso.desde, "hasta": caso.hasta, "ficha": M{"minutos": 5}}, caso.idioma)
		if texto != caso.texto || entero != caso.entero {
			t.Errorf("%+v: %s, entero=%t", caso, texto, entero)
		}
	}
}

func TestClaseYoutube(t *testing.T) {
	for _, url := range []string{"https://youtube.com/watch?v=abc_12", "https://www.youtube.com/watch?v=abc_12&t=1", "https://m.youtube.com/watch?list=x&v=abc_12", "https://youtu.be/abc_12?t=1"} {
		if m := claseYoutube.FindStringSubmatch(url); m == nil || m[1] != "abc_12" {
			t.Errorf("no se reconoció %s", url)
		}
	}
	for _, url := range []string{"https://evil.test/?youtube.com/watch?v=123456", "https://notyoutube.com/watch?v=123456", "https://youtu.be.evil.test/123456", "http://youtube.com/watch?v=123456"} {
		if claseYoutube.MatchString(url) {
			t.Errorf("se aceptó %s", url)
		}
	}
}
