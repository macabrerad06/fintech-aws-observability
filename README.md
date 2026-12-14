# Sistema Distribuido con Identidad (JWT) y Observabilidad (AWS + Grafana + Telegram)

Arquitectura distribuida de una plataforma fintech desplegada en **Amazon EC2** con **Docker Compose**, que integra un Servicio de Identidad basado en **JWT**, una API de transacciones protegida con control de roles, recolección de métricas en tiempo real con **Prometheus**, visualización en **Grafana** y notificaciones automáticas de incidentes hacia **Telegram**.

## Arquitectura del Sistema

| Componente | Puerto | Descripción |
| :--- | :--- | :--- |
| `auth-service` | `3001` | Emite tokens JWT firmados (`/auth/login`) con claims `sub`, `role` (`admin`/`cliente`) y expiración (`exp`), valida tokens (`/auth/verify`) y expone métricas (`/metrics`). |
| `tx-api` | `3002` | API de transacciones protegida con `Authorization: Bearer <token>` (`/api/pagos`), control de roles (`403`), endpoint de simulación de fallos (`/api/error`) y métricas (`/metrics`). |
| `prometheus` | `9090` (interno) | Recolecta métricas HTTP (`200`, `401`, `403`, `500` y latencia) cada `5s` desde ambos microservicios sin exposición pública. |
| `grafana` | `3000` | Tablero de observabilidad en tiempo real y motor de alertas conectado a un Bot de Telegram (`FIRING` y `RESOLVED`). |

## Estructura del Repositorio

```text
fintech-aws-observability/
├── auth-service/
│   ├── Dockerfile
│   ├── index.js
│   └── package.json
├── tx-api/
│   ├── Dockerfile
│   ├── index.js
│   └── package.json
├── prometheus/
│   └── prometheus.yml
├── scripts/
│   └── simular_incidentes.py
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## Requisitos Previos

* Docker y Docker Compose v2
* Python 3 con la librería `requests` (`pip install requests`)
* Bot de Telegram creado mediante `@BotFather` y Chat ID del grupo de operaciones

## Despliegue Rápido

1. Clonar el repositorio:
   ```bash
   git clone [https://github.com/macabrerad06/fintech-aws-observability.git](https://github.com/macabrerad06/fintech-aws-observability.git)
   cd fintech-aws-observability
   ```

2. Configurar las variables de entorno a partir de la plantilla (nunca subir el archivo `.env` al repositorio):
   ```bash
   cp .env.example .env
   ```
   Editar `.env` y asignar una clave segura en `JWT_SECRET`.

3. Construir y levantar los contenedores:
   ```bash
   docker compose up -d --build
   docker compose ps
   ```

4. Configurar **Grafana** (`http://<IP-PUBLICA-EC2>:3000`, credenciales iniciales `admin` / `admin`):
   * **Data Source:** Prometheus apuntando a `http://prometheus:9090`.
   * **Contact Point:** Telegram con el Bot API Token y el Chat ID del grupo SRE/SecOps, enlazado en *Notification policies*.
   * **Reglas de Alerta:**
     * *Incidente Operativo:* `sum(increase(http_requests_total{status_code="500"}[1m])) or vector(0)` con umbral `IS ABOVE 5`.
     * *Incidente de Seguridad:* `sum(increase(http_requests_total{status_code=~"401|403"}[1m])) or vector(0)` con umbral `IS ABOVE 10`.

## Simulación de Incidentes y Validación

Ejecutar el script automatizado para validar los tres escenarios:

```bash
python3 scripts/simular_incidentes.py
```

1. **Flujo normal:** Autenticación exitosa, verificación de JWT y pagos aprobados (`200 OK`).
2. **Incidente de seguridad:** 15 peticiones inválidas (fuerza bruta `401`, JWT manipulado `401` y escalación de rol `403`) que disparan la alerta de seguridad en Telegram.
3. **Incidente operativo:** 8 invocaciones a `/api/error` (`500`) seguidas de un periodo de espera de 75 segundos para evidenciar tanto el estado **FIRING** como la recuperación **RESOLVED**.
