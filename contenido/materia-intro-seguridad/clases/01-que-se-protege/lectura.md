La seguridad informática empieza con una pregunta que parece obvia y no lo es: **¿qué estamos protegiendo, y de qué?** Antes de hablar de hackers, contraseñas o antivirus, hay que saber qué tiene valor y qué significa que ese valor se pierda. Esta clase arma ese vocabulario. Lo vas a usar en todas las materias que siguen.

## Tres maneras de perder algo

Volvé a lo que escribiste antes de leer, sobre el teléfono perdido. Casi seguro tus preocupaciones caen en uno de estos tres grupos:

- **Que alguien vea lo que no debería.** Tus fotos, tus chats, el mail del trabajo.
- **Que alguien cambie algo.** Que use tu WhatsApp para pedirle plata a tu familia, que borre tus notas, que cambie la contraseña de tu home banking.
- **No poder usarlo vos.** Perder los contactos, quedarte sin el segundo factor del banco, no poder entrar a tu mail.

Esas tres pérdidas tienen nombre, y juntas forman la idea más usada del oficio: la **tríada CIA**, por sus siglas en inglés (*Confidentiality, Integrity, Availability*). No tiene nada que ver con la agencia de inteligencia.

### Confidencialidad

La información solo la ven quienes están autorizados a verla. Se rompe cuando alguien no autorizado accede: un empleado que mira la historia clínica de un vecino, una base de clientes filtrada, una captura de pantalla reenviada al grupo equivocado.

Fijate que la confidencialidad no es "que nadie lo vea". Tu médica tiene que poder ver tu historia clínica. La pregunta siempre es **quién está autorizado**.

### Integridad

La información y los sistemas no se modifican sin autorización, y si se modifican, se nota. Se rompe cuando alguien altera datos: cambia el CBU en una factura que te llega por mail, modifica una nota en el sistema de la facultad, inserta una transacción falsa.

La integridad también cubre el **origen**: saber que un mensaje viene de quien dice venir. Un mail que parece del banco y no lo es ataca la integridad antes que la confidencialidad: te engaña sobre de dónde viene la información.

### Disponibilidad

La información y los servicios están ahí cuando quien tiene derecho los necesita. Se rompe cuando algo deja de andar: un ransomware que cifra los archivos de una clínica, un corte de luz en el único servidor, una cuenta bloqueada, un disco que se rompe sin copia.

La disponibilidad se suele subestimar porque no tiene villano evidente. Pero para un comercio, no poder cobrar durante un sábado entero puede ser peor que una filtración.

### Las tres tiran para lados distintos

Lo interesante es que las tres compiten entre sí. Si cifrás un disco y perdés la clave, ganaste confidencialidad y perdiste disponibilidad. Si hacés diez copias de tus fotos en diez lugares, ganaste disponibilidad y perdiste confidencialidad: ahora hay diez lugares desde donde se pueden filtrar. Si exigís tres firmas para cada cambio en una base, ganaste integridad y perdiste disponibilidad para quien necesita hacer un cambio urgente.

No hay una configuración "segura" en abstracto. Hay decisiones sobre **cuál de las tres importa más para cada cosa**, y ese es el trabajo.

> **Pará y pensá.** Un hospital guarda historias clínicas. ¿Qué es peor: que se filtren, que alguien cambie el grupo sanguíneo de un paciente, o que el sistema no ande durante una guardia? Las tres son graves. Ordenalas y escribí por qué antes de seguir.

No hay una respuesta única, pero muchas personas que trabajan en salud ponen la integridad y la disponibilidad por delante de la confidencialidad: un dato mal cambiado o inaccesible en una guardia puede matar a alguien hoy, mientras que una filtración hace daño, pero más lento. Si llegaste a otro orden con buenas razones, está bien: lo que importa es que lo pensaste por propiedad y no en bloque.

## Activos: todo lo que tiene valor

Un **activo** es cualquier cosa que tiene valor para alguien y que por eso vale la pena proteger. No solo información. En la práctica conviene pensar en varias familias:

| Familia | Ejemplos en tu vida | Ejemplos en un comercio |
|---|---|---|
| Información | Fotos, chats, documentos, historia clínica | Lista de clientes, precios de proveedores, ventas del mes |
| Cuentas | Mail, home banking, redes, cuenta de la nube | Cuenta de Mercado Pago, mail del negocio, panel de la tienda online |
| Dispositivos | Teléfono, notebook, router de tu casa | Posnet, computadora de la caja, impresora fiscal |
| Servicios | Conexión a internet, la billetera virtual | Sistema de facturación, delivery, la web |
| Personas y reputación | Tu identidad, tu nombre en redes | La confianza de los clientes, el nombre del local |

Para cada activo hay que preguntarse dos cosas: **qué propiedad de la tríada importa más** y **qué pasa si se pierde**. Las fotos de tus hijos quizás importen por confidencialidad (que no circulen) y por disponibilidad (que no desaparezcan), pero casi nada por integridad. La lista de precios publicada en la vitrina de un comercio no tiene nada de confidencial: es pública. Lo que importa es su integridad, que nadie la cambie.

### Los activos dependen unos de otros

El paso que más se saltea es mirar las **dependencias**. Tu cuenta de Instagram parece un activo menor, pero ¿cómo se recupera si perdés la contraseña? Por mail. ¿Y el home banking? Por mail o por SMS al teléfono. Si alguien toma control de tu mail, toma control de todo lo que se recupera por ese mail.

Esos activos de los que dependen muchos otros son **llaves maestras**. En la vida digital de casi cualquier persona, las llaves maestras son:

- la cuenta de mail principal,
- el número de teléfono (por los códigos SMS y por WhatsApp),
- el teléfono físico, desbloqueado,
- el gestor de contraseñas, si usás uno, o la cuenta del navegador donde guardás las contraseñas.

Un inventario de activos que no marca las dependencias protege lo que se ve y deja abierto lo que importa.

### Un activo nuevo: el asistente con acceso

Hay un tipo de activo que hace cinco años casi no existía: **un asistente de IA con permisos sobre tus cosas**. Si le diste acceso a tu mail para que te resuma lo pendiente, ese asistente puede leer todo lo que vos leés. Si además puede mandar mails o tocar archivos, puede cambiar cosas en tu nombre.

Para el inventario, el asistente es un activo que **hereda los permisos que le diste**: hay que anotarlo como una llave más, con las mismas preguntas. ¿Quién lo controla? ¿Qué puede ver? ¿Qué puede cambiar? En la clase 13 vas a ver cómo se ataca a un asistente así con un texto escondido en un mail. Por ahora alcanza con que no te olvides de anotarlo.

## Cuatro palabras que no son sinónimos

En el día a día se usan mezcladas. En este oficio conviene separarlas desde el principio:

- **Activo:** lo que tiene valor. *Tu cuenta de mail.*
- **Amenaza:** lo que podría causar daño, sea una persona, un accidente o la naturaleza. *Alguien que quiere entrar a tu mail para pedir rescates de cuentas.*
- **Vulnerabilidad:** la debilidad que la amenaza puede aprovechar. *La contraseña es la misma que usás en un foro que se filtró.*
- **Control:** lo que reduce la probabilidad o el impacto. *Contraseña única y segundo factor con una app.*

Una amenaza sin vulnerabilidad no hace daño; una vulnerabilidad sin amenaza tampoco, por ahora. El **riesgo** aparece cuando hay un activo que importa, una amenaza que puede llegar y una vulnerabilidad que la deja pasar. La clase 3 lo trabaja con números. Hoy alcanza con no decir "amenaza" cuando querés decir "vulnerabilidad".

## Lo que tiene que quedar

1. La tríada: **confidencialidad** (quién ve), **integridad** (quién cambia, y de dónde viene), **disponibilidad** (cuándo se puede usar).
2. Las tres compiten: mejorar una puede empeorar otra. Por eso se decide activo por activo.
3. Un **activo** es todo lo que tiene valor, no solo datos: cuentas, dispositivos, servicios, personas, reputación, y los asistentes con permisos.
4. Las **dependencias** importan más que la lista: buscá las llaves maestras.
5. Activo, amenaza, vulnerabilidad y control son cuatro cosas distintas.

En la práctica vas a aplicar todo esto a tu propia vida digital. Hacelo a mano: el objetivo es que el razonamiento quede en tu cabeza, no en un documento.
