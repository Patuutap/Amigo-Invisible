# Amigo Invisible

Aplicación web para organizar un Amigo Invisible o regalo de Reyes. El administrador crea el sorteo con nombre, fecha, presupuesto tope y participantes. Cada persona elige su nombre y, cuando todos lo han hecho, el administrador genera las asignaciones aleatorias.

## Funcionalidad

- Creación de sorteos con código y enlace de invitación.
- La app recuerda el último sorteo y muestra «Mis sorteos» al administrador para reabrirlos, crear otros nuevos y borrar los sorteos abiertos.
- Botones para copiar el enlace y el código del sorteo.
- Lista de participantes con elección de nombre.
- Panel del administrador para editar nombre, fecha y presupuesto, y añadir o quitar participantes antes del sorteo.
- Sorteo aleatorio sin autoasignaciones: cada persona da y recibe un único regalo.
- Cada participante ve únicamente a quién le ha tocado regalar.
- Lista de deseos privada: cada persona puede añadir ideas y, después del sorteo, la persona a la que le toque regalarle puede consultarlas.
- Cuenta atrás hasta la fecha del sorteo.
- Decoración con copos de nieve, botón animado y confeti al revelar la asignación.
- Interfaz adaptable a móvil con temática de Reyes.

## Pruebas

```bash
npm test
```

## Firebase

1. En Authentication activa los proveedores **Anónimo** y **Correo/contraseña**.
2. Crea el usuario administrador en Authentication → Users.
3. Crea una base de datos Firestore en modo producción.
4. Despliega las reglas con Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

`firebase.config.js` contiene la configuración pública de la app web de Firebase. La seguridad de los datos depende de Authentication y de `firestore.rules`.

## GitHub Pages

En el repositorio, ve a **Settings → Pages**, selecciona **Deploy from a branch**, rama `main` y carpeta `/ (root)`. La app quedará disponible en la URL de GitHub Pages del repositorio.

## Privacidad y límites

- Las reglas de Firestore impiden listar las asignaciones y solo permiten leer la asignación propia.
- Las listas de deseos solo son legibles por su propietario y, después del sorteo, por la persona asignada para regalarle.
- El administrador genera el sorteo en el navegador; por tanto, técnicamente puede conocer las parejas generadas. La interfaz no las muestra y no permite consultarlas, pero esto no es una garantía contra un administrador con acceso técnico a Firebase.
- La identidad del participante se guarda en el navegador. Si se borran los datos del sitio, puede perderse el acceso a la asignación.
- El proyecto usa el plan Spark gratuito; no requiere Cloud Functions ni pago por uso.
- Solo se pueden borrar los sorteos que todavía están abiertos; los sorteos realizados se conservan.
