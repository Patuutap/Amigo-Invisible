# Amigo Invisible

Aplicación web para organizar un Amigo Invisible o regalo de Reyes. El administrador crea el sorteo con nombre, fecha, presupuesto tope y participantes. Cada persona elige su nombre y, cuando todos lo han hecho, el administrador genera las asignaciones aleatorias.

## Funcionalidad

- Creación de sorteos con código y enlace de invitación.
- Lista de participantes con elección de nombre.
- Sorteo aleatorio sin autoasignaciones: cada persona da y recibe un único regalo.
- Cada participante ve únicamente a quién le ha tocado regalar.
- El administrador no ve en la interfaz el listado completo de asignaciones.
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
- El administrador genera el sorteo en el navegador; por tanto, técnicamente puede conocer las parejas generadas. La interfaz no las muestra y no permite consultarlas, pero esto no es una garantía contra un administrador con acceso técnico a Firebase.
- La identidad del participante se guarda en el navegador. Si se borran los datos del sitio, puede perderse el acceso a la asignación.
- El proyecto usa el plan Spark gratuito; no requiere Cloud Functions ni pago por uso.
