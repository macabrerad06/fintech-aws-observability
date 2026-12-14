import time
import requests

AUTH_URL = "http://localhost:3001"
TX_URL = "http://localhost:3002"

def flujo_normal():
    print("\n=== 1. FLUJO NORMAL (Login + Verify + Pagos 200 OK) ===")
    r = requests.post(f"{AUTH_URL}/auth/login", json={"username": "miguel", "password": "123"})
    print("Login admin:", r.status_code)
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    v = requests.get(f"{AUTH_URL}/auth/verify", headers=headers)
    print("Verify JWT:", v.status_code, v.json())

    for i in range(3):
        p = requests.post(f"{TX_URL}/api/pagos", json={"monto": 150, "moneda": "USD"}, headers=headers)
        print(f"Pago {i+1}: {p.status_code} -> {p.json()}")

def incidente_seguridad():
    print("\n=== 2. INCIDENTE DE SEGURIDAD (15 peticiones 401/403 -> Alerta 2) ===")
    # 10 intentos con credenciales incorrectas (401)
    for i in range(10):
        r = requests.post(f"{AUTH_URL}/auth/login", json={"username": "miguel", "password": "clave_erronea"})
        print(f"Fuerza bruta login {i+1}: {r.status_code}")
        time.sleep(0.2)

    # 3 intentos con JWT alterado (401)
    for i in range(3):
        r = requests.post(f"{TX_URL}/api/pagos", json={"monto": 50}, headers={"Authorization": "Bearer token.falso.manipulado"})
        print(f"JWT alterado {i+1}: {r.status_code}")
        time.sleep(0.2)

    # 2 intentos de escalacion de privilegios con rol 'cliente' para monto > 1000 (403)
    rc = requests.post(f"{AUTH_URL}/auth/login", json={"username": "cliente1", "password": "123"})
    token_cliente = rc.json()["access_token"]
    for i in range(2):
        r = requests.post(f"{TX_URL}/api/pagos", json={"monto": 5000}, headers={"Authorization": f"Bearer {token_cliente}"})
        print(f"Rol no autorizado {i+1}: {r.status_code}")
        time.sleep(0.2)

def incidente_operativo():
    print("\n=== 3. INCIDENTE OPERATIVO (8 errores HTTP 500 -> Alerta 1) ===")
    r = requests.post(f"{AUTH_URL}/auth/login", json={"username": "miguel", "password": "123"})
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    for i in range(8):
        e = requests.get(f"{TX_URL}/api/error", headers=headers)
        print(f"Fallo /api/error {i+1}: {e.status_code}")
        time.sleep(0.2)

    print("\nEsperando 75 segundos sin trafico de error para evidenciar recuperacion (RESOLVED) en Telegram...")
    time.sleep(75)

if __name__ == "__main__":
    flujo_normal()
    incidente_seguridad()
    incidente_operativo()
    print("\nSimulacion completada. Revisa Grafana y el grupo de Telegram (FIRING y RESOLVED).")
