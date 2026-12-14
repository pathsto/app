# Qué se protege

Antes de hablar de ataques, firewalls o agentes, hay una pregunta que ordena todo lo demás: **¿qué estamos protegiendo, y de qué?** Quien no la contesta primero termina comprando herramientas para problemas que no tiene y dejando abiertos los que sí.

## Activos: lo que vale

Un **activo** es cualquier cosa que tiene valor para alguien y que se puede perder, dañar o usar mal. En seguridad informática pensamos sobre todo en estos:

- **Información:** los datos de clientes de un comercio, tu historia clínica, las fotos del celular, el código de un programa.
- **Sistemas y equipos:** la computadora de la caja, el servidor, el router de tu casa, el celular.
- **Servicios:** el home banking, el mail, la app de turnos de un hospital, la red Wi‑Fi.
- **Cuentas e identidades:** tu usuario de mail es un activo en sí mismo, porque con él se recuperan casi todas las demás cuentas.
- **Personas y reputación:** la confianza de los clientes, el nombre de una empresa, la tranquilidad de una familia.

El valor no está en la cosa sino en lo que pasa si falla. Un celular de diez años sin datos adentro vale poco. El mismo celular con la app del banco abierta y la cuenta de mail sincronizada vale muchísimo, aunque se venda en una feria por monedas.

## Tres propiedades: confidencialidad, integridad y disponibilidad

Cuando decimos que un activo "está seguro", casi siempre queremos decir que conserva tres propiedades. En inglés se las llama la tríada CIA (*confidentiality, integrity, availability*); en castellano, **CID**.

**Confidencialidad.** Solo quien tiene permiso puede ver la información. Se pierde cuando alguien lee lo que no debía: una base de clientes filtrada, un mail reenviado a quien no correspondía, una pantalla mirada por encima del hombro. Una vez que un dato se filtró, no se puede "desfiltrar". Por eso la confidencialidad se cuida antes, no después.

**Integridad.** La información es correcta y completa, y solo cambia cuando la cambia quien tiene permiso, de la forma prevista. Se pierde cuando alguien modifica una nota, un precio o un CBU de destino, pero también por accidente: un archivo que se corrompe, una planilla pisada con datos viejos. Lo peligroso de la integridad es que su pérdida puede pasar desapercibida: el dato sigue ahí y parece normal.

**Disponibilidad.** La información y los servicios están cuando se los necesita. Se pierde cuando un ransomware cifra todo, cuando se cae el servidor, cuando un corte de luz deja sin sistema a la caja, o cuando olvidaste la clave de algo que vos mismo cifraste. El "cuando se los necesita" importa: un sistema de guardia de un hospital necesita disponibilidad a toda hora; el reporte mensual de un comercio puede esperar hasta mañana.

Un mismo incidente suele golpear más de una propiedad. Un ransomware moderno cifra los archivos (disponibilidad) y antes se los lleva para extorsionar con publicarlos (confidencialidad). Pensar las tres por separado sirve justamente para no quedarse con la primera que se ve.

## Cuánto duele: impacto bajo, moderado o alto

No todas las pérdidas pesan igual. Un estándar muy usado del gobierno de Estados Unidos, el FIPS 199 del NIST, propone medir el impacto potencial en tres niveles:

| Nivel | Qué significa |
|---|---|
| Bajo | Un efecto adverso **limitado** |
| Moderado | Un efecto adverso **serio** |
| Alto | Un efecto adverso **severo o catastrófico** |

Lo interesante es que se mide **por propiedad**. La lista de precios de un kiosco tiene confidencialidad baja (es pública, está en la vidriera), integridad moderada (si alguien la cambia, vende a pérdida) y disponibilidad baja (se puede escribir a mano de nuevo). La agenda de turnos de un consultorio tiene otro perfil: confidencialidad alta, porque revela quién se atiende y de qué.

Estos niveles no son matemática. Son un juicio que hay que poder defender con razones: quién sale perjudicado, cuánto, y si tiene arreglo.

## Las propiedades tiran para lados distintos

Proteger una propiedad a veces debilita otra. Cifrar un disco mejora la confidencialidad, pero si se pierde la clave no lo recupera nadie, ni vos: perdiste disponibilidad. Exigir tres aprobaciones para cambiar un precio cuida la integridad, pero vuelve lento el negocio. Hacer copias de seguridad en muchos lugares mejora la disponibilidad, pero multiplica los lugares por donde se puede filtrar.

Por eso la seguridad no es "poner todo al máximo". Es decidir, para cada activo, qué propiedad importa más y cuánto estamos dispuestos a pagar por ella.

## Más allá de las tres

La tríada no lo cubre todo. Vas a encontrar otras propiedades que se suman según el caso:

- **Autenticidad:** saber que un mensaje viene de quien dice venir.
- **No repudio:** que quien hizo algo no pueda negar después que lo hizo.
- **Privacidad:** que los datos de una persona se usen solo para lo que ella espera. Se parece a la confidencialidad, pero no es lo mismo: un dato puede estar bien guardado y aun así usarse para algo que su dueño nunca aceptó.

## Y ahora, los agentes

Pensá en un asistente de IA con acceso a tu mail para que te ordene la bandeja. ¿Qué activos toca? Todos los mails, tus contactos, y algo nuevo: **la capacidad de actuar en tu nombre**. Si alguien logra engañarlo con un mail armado a propósito, puede hacerle reenviar información (confidencialidad), borrar o cambiar mensajes (integridad) o llenarte la casilla de basura (disponibilidad). Lo vas a ver en detalle en la clase 13. Por ahora alcanza con notar que la pregunta sigue siendo la misma: qué se protege y de qué.

## Para llevarte

1. Primero los activos, después las defensas.
2. Confidencialidad, integridad y disponibilidad se analizan por separado, aunque un incidente toque varias.
3. El impacto se juzga por propiedad y se defiende con razones.
4. Subir una propiedad puede bajar otra. Elegir es parte del trabajo.

---

**Fuentes.** Definiciones de impacto: glosario del NIST, "potential impact", basado en FIPS 199. Tríada CID: Bourgeois y otros, *Sistemas de información para los negocios y más allá*, capítulo 6 (LibreTexts Español, CC BY‑NC 4.0). Texto de esta lectura: GUFA, CC BY‑SA 4.0.
