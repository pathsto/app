package sitio

import (
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
)

var claseDosDigitos = regexp.MustCompile(`^[0-9]{2}$`)

func claseNumero(cl M) string {
	_, numero, _ := strings.Cut(s(cl["id"]), "/")
	return numero
}

func claseRepo(m M, ruta string) string {
	return "https://github.com/" + s(m["repo"]) + "/tree/HEAD/" + s(m["ruta"]) + "/" + ruta
}

func (c *contexto) claseAvisar(m, cl M, carpeta string) string {
	pagina := c.ruta
	if base, err := url.Parse(os.Getenv("SITE_URL")); err == nil && base.IsAbs() {
		pagina = base.ResolveReference(&url.URL{Path: c.ruta}).String()
	}
	cuerpo := "Página: " + pagina + "\nArchivo en el repo: " + s(m["ruta"]) + "/" + carpeta + "/\n\nQué está mal y, si sabés, cómo debería ser:\n"
	cod := func(x string) string { return strings.NewReplacer("~", "%7E", "%2A", "*").Replace(url.QueryEscape(x)) }
	return "https://github.com/" + s(m["repo"]) + "/issues/new?title=" + cod("Error en "+s(cl["titulo"])) + "&body=" + cod(cuerpo)
}

func (c *contexto) claseCorrelativas(m, cl M) []M {
	var res []M
	for _, id := range cadenas(cl["requiere"]) {
		mid, num, _ := strings.Cut(id, "/")
		for _, materia := range c.i.Materias {
			if materia["carrera"] != m["carrera"] || materia["id"] != mid {
				continue
			}
			for _, ref := range lista(materia["clases"]) {
				if n(ref["numero"]) != n(num) {
					continue
				}
				x := M{"titulo": ref["titulo"]}
				if d := obj(ref["detalle"]); d != nil {
					x = M{"titulo": d["titulo"], "href": c.url(s(m["carrera"]), "tramos", mid, dos(ref["numero"])), "entender": d["entender"]}
				}
				res = append(res, x)
				break
			}
			break
		}
	}
	return res
}

func (c *contexto) claseVecinas() []any {
	t := c.t
	todas, visibles := c.vecinas(false), c.vecinas(true)
	iguales := reflect.DeepEqual(todas, visibles)
	var res []any
	for j, par := range []M{todas, visibles} {
		if j == 1 && iguales {
			break
		}
		prev, next := obj(par["prev"]), obj(par["next"])
		if prev == nil && next == nil {
			continue
		}
		css := ""
		if !iguales {
			css = []string{"con-profundizar", "sin-profundizar"}[j]
		}
		v := M{"clases": []any{"gufa-pagina-vecinas", css}, "ariaLabel": t("sitio.vecinas"), "prev": vista("clase-43", M{})}
		if prev != nil {
			v["prev"] = vista("clase-42", M{"href": prev["href"], "sitioAnterior": t("sitio.anterior"), "prevLabel": prev["label"]})
		}
		if next != nil {
			v["next"] = vista("clase-44", M{"href": next["href"], "sitioSiguiente": t("sitio.siguiente"), "nextLabel": next["label"]})
		}
		res = append(res, vista("clase-41", v))
	}
	return res
}

func (c *contexto) claseObras(obras []M, fichas map[string]M) M {
	var grupos []any
	for _, grupo := range []string{"base", "profundizar"} {
		var items []any
		for _, obra := range obras {
			if obra["grupo"] != grupo {
				continue
			}
			r := fichas[s(obra["ref"])]
			items = append(items, vista("clase-47", M{"href": r["url"], "hreflang": r["idioma"], "rTitulo": claseTituloFicha(r),
				"FichaRecurso": c.vFichaRecurso(M{"ficha": r, "idioma": c.i.Codigo}), "enLinea": c.i.Motor.EnLinea(s(obra["para_que"]))}))
		}
		if len(items) > 0 {
			grupos = append(grupos, vista("clase-46", M{"gTitulo": c.t("biblio." + grupo), "gObrasMap": items}))
		}
	}
	return vista("clase-45", M{"claseBibliografia": c.t("clase.bibliografia"), "claseObras": c.t("clase.obras", M{"n": len(obras)}), "gruposMap": grupos})
}

// El atributo conserva el orden de las propiedades que lee el cliente.
func claseTerminados(xs []M) string {
	var filas []string
	for _, x := range xs {
		var pares []string
		for _, k := range []string{"camino", "id", "ambito", "clasesEnPrograma", "clases", "profundizar", "evaluacion", "anteriores", "terminados", "revertidas"} {
			if a, ok := x[k]; ok {
				pares = append(pares, jsonTexto(k)+":"+tramoJSON(a))
			}
		}
		filas = append(filas, "{"+strings.Join(pares, ",")+"}")
	}
	return "[" + strings.Join(filas, ",") + "]"
}

func (c *contexto) claseProgreso(v, m, cl M, pasos []clasePaso) {
	cambios := c.datos.Ampliadas[s(m["ambito"])+"/"+s(cl["id"])]
	if si(cambios) {
		v["valor"] = vista("clase-6", M{})
	}
	archivos := []string{"clase.json"}
	for _, x := range pasos {
		p := x.paso
		for _, k := range []string{"archivo", "solucion", "plantilla"} {
			if a, ok := p[k].(string); ok && !slices.Contains(archivos, a) {
				archivos = append(archivos, a)
			}
		}
		if si(p["agregado"]) && !slices.ContainsFunc(lista(cambios), func(cambio M) bool {
			id := s(p["id"])
			return slices.Contains(cadenas(cambio["nuevos"]), id) || slices.Contains(cadenas(cambio["pasos"]), id)
		}) && v["dataPiso"] == nil {
			v["dataPiso"] = time.Now().UTC().Add(30 * time.Minute).Format("2006-01-02T15:04:05.000Z")
		}
	}
	v["AvisoIdioma"] = c.avisoIdioma(s(cl["dir"]), archivos...)
	clave := s(m["ambito"]) + "/" + s(m["id"])
	valor, ok := c.terminados.Load(clave)
	if !ok {
		datos := ""
		if xs := modelo.TerminadosDe(c.datos.PorIdioma[c.datos.Idiomas[0]], m, false); len(xs) > 0 {
			datos = claseTerminados(xs)
		}
		valor, _ = c.terminados.LoadOrStore(clave, datos)
	}
	if valor != "" {
		v["dataTerminado"] = valor
	}
}

func (c *contexto) vclase(p M, slots ...M) M {
	m, cl, t, idioma := obj(p["materia"]), obj(p["clase"]), c.t, c.i.Codigo
	fichas := map[string]M{}
	for _, f := range lista(m["recursos"]) {
		fichas[s(f["id"])] = f
	}
	pasos := c.claseRecorrido(cl, fichas)
	num, minutos := claseNumero(cl), n(cl["minutos"])
	rotulo := claseEscape.Replace(t("clase.meta", M{"n": num})) + " · " + claseEscape.Replace(textos.AlrededorDeClase(minutos, c.i.T))
	descripcion := t("clase.bajada")
	var objetivos []string
	for _, x := range cadenas(cl["objetivos"]) {
		objetivos = append(objetivos, sinFormato(x))
	}
	if len(objetivos) > 0 {
		descripcion = strings.TrimSuffix(s(cl["titulo"])+": "+strings.Join(objetivos, "; "), ".") + "."
	}
	pagina := M{"titulo": cl["titulo"], "idioma": idioma, "rotulo": rotulo, "ancho": "lectura", "descripcion": descripcion, "avisos": false, "sinVecinas": true}
	bajada := M{"claseBajada": t("clase.bajada")}
	if estado := s(cl["estado"]); estado != "publicada" {
		if estado == "" {
			estado = "borrador"
		}
		bajada["claseEstado"] = vista("clase-3", M{"t": t("estado." + estado)})
	}
	v := M{"dataCarrera": m["ambito"], "dataClase": cl["id"], "dataVersion": cl["version"], "dataTotal": cl["minutos"],
		"ariaLabel": t("progreso.titulo"), "progresoHechos": t("progreso.hechos", M{"hechos": 0, "n": len(pasos)}), "quedan": textos.Quedan(float64(minutos), minutos, c.i.T),
		"vozEscuchar": t("voz.escuchar"), "SaberAntes": c.vSaberAntes(M{"idioma": idioma, "escrito": cl["saber_antes"], "correlativas": c.claseCorrelativas(m, cl)}),
		"ariaLabel18": t("clase.indice"), "claseIndice": t("clase.indice"), "claseFin": t("clase.fin"), "claseSobre": t("clase.sobre"),
		"TresPreguntas": c.vTresPreguntas(M{"preguntas": cl, "idioma": idioma, "objetivos": cl["objetivos"], "conAntes": false}), "vecinasMap": c.claseVecinas()}
	if m["ambito"] != m["carrera"] {
		v["dataAntes"] = m["carrera"]
	}
	for _, ref := range lista(m["clases"]) {
		if dos(ref["numero"]) == num && ref["nivel"] == "profundizar" {
			bajada["profunda"] = vista("clase-2", M{"profundizarEtiqueta": t("profundizar.etiqueta")})
			v["profunda"] = vista("clase-5", M{"profundizarClase": t("profundizar.clase"), "MostrarProfundizar": c.vMostrarProfundizar(M{"idioma": idioma, "camino": m["carrera"], "foco": "h1"})})
			break
		}
	}
	c.claseProgreso(v, m, cl, pasos)
	c.clasePasos(v, m, cl, fichas, pasos)
	if obras := lista(cl["bibliografia"]); len(obras) > 0 {
		v["obrasLength"] = c.claseObras(obras, fichas)
	}
	if si(m["repo"]) {
		carpeta := "clases/" + filepath.Base(s(cl["dir"]))
		pagina["mejora"] = claseRepo(m, carpeta)
		v["avisar"] = vista("clase-48", M{"href": c.claseAvisar(m, cl, carpeta), "errorLink": t("error.link")})
	}
	if claseDosDigitos.MatchString(num) {
		v["numeroClase"] = vista("clase-49", M{"Foro": c.vForo(M{"idioma": idioma, "ambito": m["ambito"], "materia": m["id"], "clase": num, "hrefTramo": c.url(s(m["carrera"]), "tramos", s(m["id"]))})})
	}
	return vista("clase", M{"Pagina": c.vPagina(pagina, M{"bajada": vista("clase-1", bajada), "default": vista("clase-4", v)})})
}
