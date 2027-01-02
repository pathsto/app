package armar

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sync"

	"github.com/evanw/esbuild/pkg/api"
)

// Medio identifica una operación de tools/medios.mjs, con opciones fijas
// para cada modo. La caché vive sólo durante la ejecución de esas versiones
// de KaTeX, beautiful-mermaid y el compactador; no se comparte entre builds.
type Medio struct {
	Fuente string `json:"fuente"`
	Modo   string `json:"modo"` // linea, bloque o diagrama
}

type Medios struct {
	mu      sync.Mutex
	entrada *json.Encoder
	salida  *json.Decoder
	cache   map[Medio]string
}

// ConMedios comparte un único proceso entre Markdown, imágenes e índice.
func ConMedios(ctx context.Context, raiz string, fn func(*Medios) error) (err error) {
	dir, e := filepath.Abs(raiz)
	if e != nil {
		return e
	}
	r, e := compilar(api.BuildOptions{AbsWorkingDir: dir, EntryPoints: []string{"tools/medios-lote.mjs"}, Platform: api.PlatformNode, Packages: api.PackagesExternal})
	if e != nil {
		return e
	}
	// import.meta.url de los productores resuelve la raíz un nivel arriba.
	f, e := os.CreateTemp("", "medios-*.mjs")
	if e != nil {
		return e
	}
	defer os.Remove(f.Name())
	_, e = f.Write(r.OutputFiles[0].Contents)
	if e = errors.Join(e, f.Close()); e != nil {
		return e
	}
	// Cargar el temporal como módulo virtual de site para resolver paquetes
	// e import.meta.url desde el proyecto sin escribir en el árbol fuente.
	const cargar = `
 import { registerHooks } from "node:module";
 import { readFileSync } from "node:fs";
 const entrada = new URL("./medios-lote.mjs", import.meta.url).href;
 registerHooks({
   load(url, contexto, siguiente) {
     if (url !== entrada) return siguiente(url, contexto);
     return { format: "module", source: readFileSync(process.argv[1]), shortCircuit: true };
   },
   resolve(nombre, contexto, siguiente) {
     if (nombre === entrada) return { url: entrada, shortCircuit: true };
     return siguiente(nombre, contexto);
   }
 });
 await import(entrada);`
	hijo, cancelar := context.WithCancel(ctx)
	defer cancelar()
	cmd := exec.CommandContext(hijo, "node", "--input-type=module", "-e", cargar, f.Name())
	cmd.Dir = filepath.Join(dir, "site")
	cmd.Stderr = os.Stderr
	in, e := cmd.StdinPipe()
	if e != nil {
		return e
	}
	out, e := cmd.StdoutPipe()
	if e != nil {
		in.Close()
		return e
	}
	if e = cmd.Start(); e != nil {
		in.Close()
		out.Close()
		return e
	}
	completo := false
	defer func() {
		in.Close()
		if !completo {
			out.Close()
			cancelar()
		}
		err = errors.Join(err, cmd.Wait())
	}()
	err = fn(&Medios{entrada: json.NewEncoder(in), salida: json.NewDecoder(out), cache: map[Medio]string{}})
	completo = err == nil
	return err
}

func (m *Medios) pedir(tarea string, datos, destino any) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.intercambiar(tarea, datos, destino)
}

func (m *Medios) intercambiar(tarea string, datos, destino any) error {
	if e := m.entrada.Encode(map[string]any{"tarea": tarea, "datos": datos}); e != nil {
		return e
	}
	resp := struct {
		Resultado any
		Error     string
	}{Resultado: destino}
	if e := m.salida.Decode(&resp); e != nil {
		return fmt.Errorf("%s: %w", tarea, e)
	}
	if resp.Error != "" {
		return fmt.Errorf("%s: %s", tarea, resp.Error)
	}
	return nil
}

// Render devuelve una respuesta por aparición, incluso si se repite.
func (m *Medios) Render(lote []Medio) ([]string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	pendientes := []Medio{}
	vistos := map[Medio]bool{}
	for _, x := range lote {
		if x.Modo != "linea" && x.Modo != "bloque" && x.Modo != "diagrama" {
			return nil, fmt.Errorf("modo desconocido: %q", x.Modo)
		}
		if _, ok := m.cache[x]; !ok && !vistos[x] {
			pendientes = append(pendientes, x)
			vistos[x] = true
		}
	}
	if len(pendientes) > 0 {
		var html []string
		if e := m.intercambiar("render", pendientes, &html); e != nil {
			return nil, e
		}
		if len(html) != len(pendientes) {
			return nil, errors.New("lote de medios incompleto")
		}
		for i, x := range pendientes {
			m.cache[x] = html[i]
		}
	}
	salida := make([]string, len(lote))
	for i, x := range lote {
		salida[i] = m.cache[x]
	}
	return salida, nil
}

type Indice struct {
	Idioma    string            `json:"idioma"`
	Registros []json.RawMessage `json:"registros"` // Registro de explorar-registro.ts
}

func (m *Medios) Pagefind(lenguas []Indice, salida string) error {
	var archivos map[string][]byte
	if e := m.pedir("indice", lenguas, &archivos); e != nil {
		return e
	}
	return escribirTodos(salida, archivos)
}

func (m *Medios) Recursos(dirs []string, salida string) (string, error) {
	var r struct {
		Archivos map[string][]byte
		Hoja     string
	}
	if dirs == nil {
		dirs = []string{}
	}
	if e := m.pedir("recursos", dirs, &r); e != nil {
		return "", e
	}
	return r.Hoja, escribirTodos(salida, r.Archivos)
}

func escribirTodos(dir string, archivos map[string][]byte) error {
	for p, b := range archivos {
		if e := escribir(dir, p, b); e != nil {
			return e
		}
	}
	return nil
}

// Parametros y Valores acceden al adaptador de vistas en el proceso del catálogo.
func (m *Medios) Parametros(destino any) error     { return m.pedir("parametros", nil, destino) }
func (m *Medios) Valores(datos, destino any) error { return m.pedir("valores", datos, destino) }
