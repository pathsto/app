package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/pathsto/app/internal/contenido"
	"github.com/pathsto/app/internal/desplegar"
	"github.com/pathsto/app/internal/peso"
	"github.com/pathsto/app/internal/sitio"
	"github.com/pathsto/app/internal/validar"
	"github.com/pathsto/app/internal/validarhtml"
)

func ejecutar(args []string) error {
	inicio := time.Now()
	uso := errors.New("uso: pathsto armar [--destino carpeta] | validar [carpeta] | validar-html <dist> | desplegar revisar|preparar | peso | traer | planes")
	if len(args) == 0 {
		return uso
	}
	cmd, args := args[0], args[1:]
	switch cmd {
	case "armar":
		if v := os.Getenv("CARRERA"); v != "" && os.Getenv("CAMINOS") == "" && os.Getenv("CARRERAS") == "" && os.Getenv("CONTENT_DIR") == "" {
			if e := os.Setenv("CAMINOS", v); e != nil {
				return e
			}
			defer os.Unsetenv("CAMINOS")
		}
		destino := "site/dist"
		if len(args) == 2 && args[0] == "--destino" {
			destino = args[1]
		} else if len(args) != 0 {
			return uso
		}
		n, e := sitio.Armar(context.Background(), destino)
		if e == nil {
			fmt.Printf("%d páginas en %d ms\n", n, time.Since(inicio).Milliseconds())
		}
		return e
	case "validar-html":
		validarhtml.Ejecutar(args)
		return nil
	case "desplegar":
		return desplegar.Ejecutar(args)
	case "peso":
		if len(args) == 1 && !strings.HasPrefix(args[0], "-") {
			args = []string{"--dist", args[0]}
		}
		return peso.Ejecutar(args)
	case "traer", "validar", "planes":
		c, e := contenido.Configuracion()
		if e != nil {
			return e
		}
		if cmd == "traer" {
			return c.Traer(args)
		}
		c, e = c.Entorno()
		if e != nil {
			return e
		}
		if cmd == "validar" && len(args) == 1 {
			c = c.Seleccionar(args[0])
		} else if len(args) > 0 {
			return uso
		}
		s, e := c.Cargar("es")
		if e != nil {
			return e
		}
		if cmd == "planes" {
			return json.NewEncoder(os.Stdout).Encode(s.Catalogo().Planes)
		}
		if e = validar.Revisar(s); e != nil {
			return e
		}
		fmt.Printf("Caminos: %d, bases: %d, cursos: %d, clases: %d. 0 errores en %d ms\n", len(s.Caminos), len(s.Bases), len(s.Cursos), len(s.Catalogo().Planes), time.Since(inicio).Milliseconds())
		return nil
	default:
		return uso
	}
}

func main() {
	if e := ejecutar(os.Args[1:]); e != nil {
		fmt.Fprintln(os.Stderr, "error:", e)
		os.Exit(1)
	}
}
