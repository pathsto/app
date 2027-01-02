// Package armar materializa los recursos estáticos.
package armar

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/evanw/esbuild/pkg/api"
)

// Metafile usa rutas relativas a site/src como claves. El marco pide la
// entrada de cada componente en orden de aparición, no todas las del grafo.
type Metafile map[string]Entrada
type Entrada struct{ URL, CSS string }

// El módulo virtual incluye todos los idiomas sin mantener otra lista de archivos.
func diccionarios() api.Plugin {
	return api.Plugin{Name: "diccionarios", Setup: func(b api.PluginBuild) {
		b.OnResolve(api.OnResolveOptions{Filter: "^pathsto:diccionarios$"}, func(a api.OnResolveArgs) (api.OnResolveResult, error) {
			return api.OnResolveResult{Namespace: "diccionarios", Path: filepath.Join(a.ResolveDir, "../textos")}, nil
		})
		b.OnLoad(api.OnLoadOptions{Namespace: "diccionarios", Filter: ".*"}, func(a api.OnLoadArgs) (api.OnLoadResult, error) {
			archivos, e := filepath.Glob(filepath.Join(a.Path, "*.json"))
			if e != nil {
				return api.OnLoadResult{}, e
			}
			if len(archivos) == 0 {
				return api.OnLoadResult{}, fmt.Errorf("faltan diccionarios en %s", a.Path)
			}
			var js strings.Builder
			js.WriteString("export default {")
			for _, f := range archivos {
				nombre := filepath.Base(f)
				fmt.Fprintf(&js, "%q:require(%q),", strings.TrimSuffix(nombre, ".json"), "./"+nombre)
			}
			js.WriteString("};")
			s := js.String()
			return api.OnLoadResult{Contents: &s, Loader: api.LoaderJS, ResolveDir: a.Path}, nil
		})
	}}
}

func compilar(o api.BuildOptions) (api.BuildResult, error) {
	o.Bundle = true
	o.Format = api.FormatESModule
	o.Plugins = []api.Plugin{diccionarios()}
	r := api.Build(o)
	if len(r.Errors) > 0 {
		return r, fmt.Errorf("esbuild: %s", strings.Join(api.FormatMessages(r.Errors, api.FormatMessagesOptions{Kind: api.ErrorMessage}), "\n"))
	}
	return r, nil
}

// Cliente escribe en un directorio temporal del armado. No adelanta imports
// dinámicos (foro, sincronización, QR, etc. quedan donde los pide su módulo).
func Cliente(raiz, salida string) (Metafile, error) {
	src, e := filepath.Abs(filepath.Join(raiz, "site/src"))
	if e != nil {
		return nil, e
	}
	out, e := filepath.Abs(filepath.Join(salida, "_astro"))
	if e != nil {
		return nil, e
	}
	var entradas []api.EntryPoint
	sanear := strings.NewReplacer("[", "_", "]", "_")
	agregar := func(p string) {
		nombre := strings.TrimSuffix(filepath.Base(p), filepath.Ext(p))
		entradas = append(entradas, api.EntryPoint{InputPath: p, OutputPath: sanear.Replace(nombre)})
	}
	e = fs.WalkDir(os.DirFS(src), ".", func(p string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		switch filepath.Ext(p) {
		case ".ts":
			if strings.HasPrefix(p, "entradas/") || strings.HasPrefix(p, "lib/") && (strings.HasSuffix(p, "-cliente.ts") || p == "lib/clase.ts" || p == "lib/voz.ts" || p == "lib/llevar-pagina.ts") {
				agregar(p)
			}
		case ".css":
			if strings.HasPrefix(p, "styles/") {
				agregar(p)
			}
		}
		return nil
	})
	if e != nil {
		return nil, e
	}
	r, e := compilar(api.BuildOptions{
		AbsWorkingDir: src, EntryPointsAdvanced: entradas, Outdir: out,
		EntryNames: "[name]-[hash]", ChunkNames: "chunk-[hash]", AssetNames: "[name]-[hash]",
		Loader: map[string]api.Loader{".woff2": api.LoaderFile}, Splitting: true, Metafile: true,
		MinifyIdentifiers: true, MinifySyntax: true, MinifyWhitespace: true,
	})
	if e != nil {
		return nil, e
	}
	var meta struct {
		Outputs map[string]struct {
			EntryPoint, CSSBundle string
			Inputs                map[string]json.RawMessage
		}
	}
	if e = json.Unmarshal([]byte(r.Metafile), &meta); e != nil {
		return nil, e
	}
	urls := Metafile{}
	for p, x := range meta.Outputs {
		if filepath.Ext(p) == ".woff2" {
			for origen := range x.Inputs {
				urls[origen] = Entrada{URL: "/_astro/" + filepath.Base(p)}
			}
		}
		if x.EntryPoint == "" {
			continue
		}
		entrada := Entrada{URL: "/_astro/" + filepath.Base(p)}
		if x.CSSBundle != "" {
			entrada.CSS = "/_astro/" + filepath.Base(x.CSSBundle)
		}
		urls[x.EntryPoint] = entrada
	}
	for _, f := range r.OutputFiles {
		if e := escribir(salida, "_astro/"+filepath.Base(f.Path), f.Contents); e != nil {
			return nil, e
		}
	}
	return urls, nil
}
