import { iniciarMostrar } from "../lib/niveles-cliente";
for (const boton of document.querySelectorAll<HTMLButtonElement>("[data-mostrar]")) iniciarMostrar(boton);
