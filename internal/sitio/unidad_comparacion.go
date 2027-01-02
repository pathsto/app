package sitio

import (
	"regexp"
	"strings"

	"github.com/pathsto/app/internal/md"
	"github.com/pathsto/app/internal/modelo"
	"github.com/pathsto/app/internal/textos"
	"golang.org/x/net/html"
)

func (c *contexto) vResumenCierre(p M, slots ...M) M {
	t := modelo.TextosCurso(c.i, obj(p["curso"])).T
	l := obj(obj(p["parte"])["leccion"])
	var notas []any
	for _, nota := range lista(p["notas"]) {
		notas = append(notas, vista("ResumenCierre-1", M{"clases": []any{"gufa-nota", nota["class"]}, "nTexto": nota["texto"]}))
	}
	v := M{"duracion": textos.Duracion(float64(n(l["minutos"]))), "notasMap": notas}
	campo := s(p["campo"])
	if a := obj(l["ficha"])[campo]; si(a) {
		v["ficha"] = vista("ResumenCierre-2", M{"t": t("lecciones." + campo), "valor": a})
	}
	return vista("ResumenCierre", v)
}

func unidadSi(ok bool, a, b string) string {
	if ok {
		return a
	}
	return b
}

var unidadEntidad = regexp.MustCompile(`(?i)&amp;(#\d{1,7}|#x[\da-f]{1,6}|\w+);`)

// Como lineaSegura, mantiene las entidades escritas y solo enlaza direcciones web.
// El código conserva el escape de Markdown, incluso para los apóstrofos.
func unidadLinea(x any) string {
	src := s(x)
	z := html.NewTokenizer(strings.NewReader(md.MDLinea(src)))
	var b strings.Builder
	var codigo, omitirEnlace bool
	for {
		tipo := z.Next()
		if tipo == html.ErrorToken {
			return b.String()
		}
		raw := string(z.Raw())
		switch tipo {
		case html.TextToken:
			if !codigo {
				raw = unidadEntidad.ReplaceAllString(strings.ReplaceAll(raw, "&#39;", "'"), "&$1;")
			}
		case html.StartTagToken, html.SelfClosingTagToken:
			tag := z.Token()
			switch tag.Data {
			case "code":
				codigo = true
			case "img":
				// Una imagen no admitida se lee como texto.
				return unidadEscapar(src)
			case "a":
				omitirEnlace = true
				for _, a := range tag.Attr {
					if a.Key == "href" {
						href := strings.ToLower(a.Val)
						omitirEnlace = !strings.HasPrefix(href, "https://") && !strings.HasPrefix(href, "http://")
					}
				}
				if omitirEnlace {
					continue
				}
			}
		case html.EndTagToken:
			switch z.Token().Data {
			case "code":
				codigo = false
			case "a":
				if omitirEnlace {
					continue
				}
			}
		}
		b.WriteString(raw)
	}
}

func unidadEscapar(src string) string {
	esc := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", "\"", "&quot;")
	return unidadEntidad.ReplaceAllString(esc.Replace(src), "&$1;")
}

func (c *contexto) vComparacion(p M, slots ...M) M {
	d := obj(p["datos"])
	t := func(k string) string { return c.t("comparacion." + k) }
	rotulo := func(k string) string {
		if r := obj(d["rotulos"])[k]; r != nil {
			return s(r)
		}
		return t(k)
	}
	clase := func(ok bool) string { return unidadSi(ok, "comp-si", "comp-no") }
	icono := func(ok bool) string { return unidadSi(ok, "M4 12.5 9.5 18 20 6.5", "M6 6l12 12M18 6 6 18") }
	linea := unidadLinea
	texto := func(num string, x any) any {
		if !si(x) {
			return nil
		}
		return vista("Comparacion-"+num, M{"lineaSegura": linea(x)})
	}
	var pasos, estados, acciones, reales, marcas, chicas, opciones, fallos []any
	for j, k := range []string{"pedido", "accion", "estados", "veredicto"} {
		pasos = append(pasos, vista("Comparacion-2", M{
			"hidden": j > 0,
			"paso":   c.t("comparacion.paso", M{"n": j + 1, "total": 4}),
			"c":      t("pasos." + k),
		}))
	}
	for _, k := range []string{"inicial", "esperado"} {
		e := obj(d[k])
		estados = append(estados, vista("Comparacion-4", M{"k": rotulo(k), "valor": e["estado"], "valor2": texto("5", e["texto"])}))
	}
	esperado := obj(d["esperado"])
	for j, r := range lista(d["resultados"]) {
		real := obj(r["real"])
		pasa, actuo := real["estado"] == esperado["estado"], si(r["actuo"])
		signo := unidadSi(pasa, "=", "≠")
		coincide := t(unidadSi(pasa, "igual", "distinto"))
		veredicto := t(unidadSi(pasa, "pasa", "noPasa"))
		resultado := func(num string, v M) M {
			v["dataResultado"] = r["id"]
			v["hidden"] = j > 0
			return vista("Comparacion-"+num, v)
		}
		acciones = append(acciones, resultado("7", M{
			"clases":      []any{"comp-caja", "comp-marca", clase(actuo)},
			"d":           icono(actuo),
			"k":           rotulo("hizo"),
			"lineaSegura": linea(r["hizo"]),
		}))
		reales = append(reales, resultado("10", M{
			"clases":      []any{"comp-caja", clase(pasa)},
			"k":           rotulo("real"),
			"rRealEstado": real["estado"],
			"rRealTexto":  texto("11", real["texto"]),
		}))
		marcas = append(marcas, resultado("12", M{"clases": []any{"comp-coincide", clase(pasa)}, "rPasa": signo, "coincide": coincide}))
		chicas = append(chicas, resultado("14", M{
			"rRealEstado": real["estado"],
			"clases":      []any{"comp-chica", clase(pasa)},
			"rPasa":       signo,
			"coincide":    coincide,
		}))
		opciones = append(opciones, vista("Comparacion-15", M{
			"name":        s(p["id"]) + "-resultado",
			"value":       r["id"],
			"checked":     j == 0,
			"dataAnuncio": rotulo("real") + ": " + s(real["estado"]) + ". " + coincide + ". " + veredicto,
			"rNombre":     r["nombre"],
		}))
		fallos = append(fallos, resultado("16", M{
			"clases":    []any{"comp-caja", clase(pasa)},
			"d":         icono(pasa),
			"veredicto": veredicto,
			"rPor_que":  texto("17", r["por_que"]),
		}))
	}
	x := obj(d["textos"])
	v := M{"ariaLabel": d["titulo"], "PASOSMap": pasos,
		"datosTextos": texto("3", x["pedido"]), "k": rotulo("pide"), "lineaSegura": linea(d["pide"]), "valor": estados,
		"datosTextos7": texto("6", x["accion"]), "k8": rotulo("responde"), "lineaSegura9": linea(d["responde"]), "resultadosMap": acciones,
		"datosTextos11": texto("8", x["estados"]), "k12": rotulo("esperado"), "datosEsperadoEstado": esperado["estado"], "datosEsperadoTexto": texto("9", esperado["texto"]), "resultadosMap15": reales, "resultadosMap16": marcas,
		"datosTextos17": texto("13", x["veredicto"]), "k18": rotulo("responde"), "lineaSegura19": linea(d["responde"]), "k20": rotulo("esperado"), "datosEsperadoEstado21": esperado["estado"], "k22": rotulo("real"), "resultadosMap23": chicas,
		"resultado": t("resultado"), "resultadosMap25": opciones, "resultadosMap26": fallos, "anterior": t("anterior"), "dataVolver": t("volver"), "siguiente": t("siguiente")}
	if si(p["conEstilo"]) {
		v["conEstilo"] = vista("Comparacion-1", M{"href": c.activos.Cliente["styles/comparacion.css"].URL})
	}
	return vista("Comparacion", v)
}
