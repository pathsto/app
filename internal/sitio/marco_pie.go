package sitio

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/modelo"
)

const marcoApp = "https://github.com/pathsto/app"

type marcoPie struct {
	repos           []any
	licencias       []string
	sinDato, atajos bool
}

func marcoLicencia(dir string) string {
	for _, archivo := range []string{"LICENSE", "LICENSE.md", "LICENSE.txt"} {
		b, err := os.ReadFile(filepath.Join(dir, archivo))
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			panic(err)
		}
		linea, _, _ := strings.Cut(strings.TrimSpace(string(b)), "\n")
		titulo := strings.ToLower(linea)
		if strings.HasPrefix(titulo, "mit license") {
			return "MIT"
		}
		if strings.HasPrefix(strings.TrimPrefix(titulo, "creative commons "), "cc0 1.0") {
			return "CC0-1.0"
		}
		partes := regexp.MustCompile(`^creative commons attribution([a-z-]*) ([0-9]\.[0-9])`).FindStringSubmatch(titulo)
		if partes != nil {
			sigla, ok := map[string]string{"": "", "-sharealike": "-SA", "-noncommercial-sharealike": "-NC-SA", "-noncommercial-noderivatives": "-NC-ND", "-noncommercial": "-NC", "-noderivatives": "-ND"}[partes[1]]
			if ok {
				return "CC-BY" + sigla + "-" + partes[2]
			}
		}
		break
	}
	return ""
}
func marcoLicenciaEnlace(id, idioma string) (string, string) {
	if id == "CC0-1.0" {
		return "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/deed." + idioma
	}
	p := regexp.MustCompile(`^CC-(BY(-[A-Z]{2})*)-([0-9]\.[0-9])$`).FindStringSubmatch(id)
	if p == nil {
		return id, ""
	}
	return "CC " + p[1] + " " + p[3], "https://creativecommons.org/licenses/" + strings.ToLower(p[1]) + "/" + p[3] + "/deed." + idioma
}

func (c *contexto) marcoDatosPie() marcoPie {
	clave := "pie:" + c.i.Codigo
	if d, ok := c.barras.Load(clave); ok {
		return d.(marcoPie)
	}
	config, err := contenido.Configuracion()
	if err != nil {
		panic(err)
	}
	config = config.Entorno()
	configuradas := map[string]string{}
	for _, r := range config.Todos() {
		if r.Repo != "" {
			dir, err := filepath.Abs(r.Dir)
			if err != nil {
				panic(err)
			}
			configuradas[dir] = r.Repo
		}
	}
	var bases []M
	for _, dir := range c.datos.Dirs {
		ruta := filepath.Join(dir, "base.json")
		if _, err := os.Stat(ruta); os.IsNotExist(err) {
			continue
		}
		b := modelo.LeerEn(ruta, c.i.Codigo)
		b["dir"] = dir
		bases = append(bases, b)
	}
	d := marcoPie{repos: []any{vista("Pie-3", M{"href": marcoApp, "nombre": c.t("pie.app")})}}
	vistos := map[string]bool{"pathsto/app": true}
	for _, x := range slices.Concat(c.i.Carreras, bases, c.i.Cursos) {
		dir := s(x["dir"])
		repo := s(x["repo"])
		if x["repo"] == nil {
			repo = configuradas[dir]
		}
		repo = config.Vigente(repo)
		titulo := x["titulo"]
		if x["coleccion"] == "atajos" {
			d.atajos = true
			if !si(x["individual"]) {
				titulo = c.t("portada.coleccion")
				dir = filepath.Dir(filepath.Dir(dir))
			}
		}
		if repo != "" && !vistos[repo] {
			vistos[repo] = true
			d.repos = append(d.repos, vista("Pie-3", M{"href": "https://github.com/" + repo, "nombre": titulo}))
		}
		licencia := s(x["licencia"])
		if licencia == "" {
			licencia = marcoLicencia(dir)
		}
		if licencia == "" {
			d.sinDato = true
		} else if !slices.Contains(d.licencias, licencia) {
			d.licencias = append(d.licencias, licencia)
		}
	}
	valor, _ := c.barras.LoadOrStore(clave, d)
	return valor.(marcoPie)
}

func (c *contexto) vPie(p M, slots ...M) M {
	d := c.marcoDatosPie()
	inicio := c.url()
	portada := c.ruta == inicio
	fila, enlace, texto, falta := "Pie-10", "Pie-11", "Pie-12", "Pie-13"
	unica, otras := "pie.materialRepo", "pie.materialOtras"
	if portada {
		fila, enlace, texto, falta = "Pie-5", "Pie-6", "Pie-7", "Pie-8"
		unica, otras = "portada.licencia", "portada.otras"
	}
	var licencias []any
	for i, id := range d.licencias {
		nombre, href := marcoLicenciaEnlace(id, c.i.Codigo)
		l := vista(texto, M{"lNombre": nombre})
		if href != "" {
			l = vista(enlace, M{"href": href, "hreflang": c.i.Codigo, "lNombre": nombre})
		}
		item := M{"lUrl": l}
		if i > 0 {
			item["i"] = " · "
		}
		licencias = append(licencias, vista(fila, item))
	}
	v := M{"pieCodigo": c.t("pie.codigo"), "pieTema": c.t("pie.tema"), "pieTemaAuto": c.t("pie.temaAuto"), "pieTemaClaro": c.t("pie.temaClaro"), "pieTemaOscuro": c.t("pie.temaOscuro")}
	material := v
	if portada {
		material = M{}
	}
	if !portada || len(licencias) > 0 || d.sinDato {
		material["pieMaterial"] = c.t("pie.material")
		material["valor"] = " "
		material["materialLicenciasMap"] = licencias
		if d.sinDato {
			aviso := c.t(unica)
			if len(licencias) > 0 {
				aviso = " · " + c.t(otras)
			}
			material["materialSinDato"] = vista(falta, M{"materialLicenciasLength": aviso})
		}
		if portada {
			v["valor"] = vista("Pie-4", material)
		}
	}
	const mit = marcoApp + "/blob/main/LICENSE"
	if !portada {
		v["valor4"] = " "
		v["href"] = mit
		v["href7"] = p["mejora"]
		if p["mejora"] == nil {
			v["href7"] = marcoApp
		}
		v["pieMejora"] = c.t("pie.mejora")
		return vista("Pie", M{"portada": vista("Pie-9", v)})
	}
	v["href"] = inicio
	v["MARCA"] = marcoMarca
	if d.atajos {
		v["t"] = c.t("portada.pie")
		v["hayAtajos"] = vista("Pie-2", M{"href": c.url("atajos"), "atajosTitulo": c.t("atajos.titulo")})
	} else {
		v["t"] = c.t("portada.pieSimple")
	}
	v["href3"] = c.url("explorar")
	v["encabezadoExplorar"] = c.t("encabezado.explorar")
	v["href6"] = c.url("acerca")
	v["barraAcerca"] = c.t("barra.acerca")
	v["href8"] = c.url("mi-avance") + "#guardar"
	v["barraCuenta"] = c.t("barra.cuenta")
	v["portadaFuentes"] = c.t("portada.fuentes")
	v["reposMap"] = d.repos
	v["href12"] = inicio + "#como-contribuir"
	v["pieContribuir"] = c.t("pie.contribuir")
	v["pieLicencias"] = c.t("pie.licencias")
	v["href17"] = mit
	return vista("Pie", M{"portada": vista("Pie-1", v)})
}
