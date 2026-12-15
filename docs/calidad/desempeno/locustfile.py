"""Prueba de carga de NewGlass con Locust (ISO/IEC 25010: eficiencia de desempeño).

Simula usuarios que entran a la web publicada (GitHub Pages) y a la API (Heroku) a la vez.
Solo usa pantallas y rutas de lectura: no inicia sesión, no crea pedidos y no lanza
optimizaciones, para no cambiar los datos reales.

Ejecución (genera el informe HTML y los CSV que se muestran en el README):

    pip install locust
    locust -f docs/calidad/desempeno/locustfile.py --headless \
        --html docs/calidad/desempeno/informe-locust.html \
        --csv docs/calidad/desempeno/locust

Etapas: 10, 25, 50 y 100 usuarios simultáneos, 45 s cada una (3 minutos en total).
"""
import os

from locust import HttpUser, LoadTestShape, between, task

API = "https://newglass-api-staging-5f52e8e9b00c.herokuapp.com"
WEB = "https://melendezzz26.github.io"


class Base(HttpUser):
    abstract = True

    def on_start(self):
        # Respeta el proxy y los certificados de la red desde la que se ejecuta (si los hay).
        proxy = os.getenv("HTTPS_PROXY") or os.getenv("https_proxy")
        if proxy:
            self.client.proxies = {"https": proxy, "http": proxy}
        bundle = os.getenv("REQUESTS_CA_BUNDLE") or os.getenv("SSL_CERT_FILE")
        if bundle:
            self.client.verify = bundle


class VisitanteWeb(Base):
    """Persona que abre la página de NewGlass y descarga sus archivos."""
    host = WEB
    weight = 1
    wait_time = between(1, 3)

    @task
    def abrir_pagina(self):
        with self.client.get("/newglass-frontend/", name="WEB página de inicio", catch_response=True) as page:
            if page.status_code != 200 or "NewGlass" not in page.text:
                page.failure(f"respuesta inesperada {page.status_code}")
                return
            assets = [part.split('"')[1] for part in page.text.split()
                      if part.startswith(('src="/newglass-frontend/assets/', 'href="/newglass-frontend/assets/'))]
        for asset in assets:
            self.client.get(asset, name="WEB archivos JS/CSS")


class UsuarioApi(Base):
    """Cliente de la API: estado del servicio y una ruta protegida sin sesión (pasa por la autenticación)."""
    host = API
    weight = 2
    wait_time = between(1, 2)

    @task(3)
    def servicio_vivo(self):
        self.client.get("/health/live", name="API /health/live")

    @task(2)
    def raiz(self):
        self.client.get("/", name="API / (estado del backend)")

    # /health/ready no se usa: a propósito atiende una sola comprobación de BD a la vez
    # (protección contra abuso) y responde 503 a las demás, así que no mide capacidad.

    @task(1)
    def ruta_protegida_sin_sesion(self):
        # Sin token debe responder 401: comprueba que la seguridad sigue activa bajo carga.
        with self.client.get("/api/orders", name="API /api/orders sin sesión (espera 401)",
                             catch_response=True) as response:
            if response.status_code == 401:
                response.success()
            else:
                response.failure(f"esperaba 401 y llegó {response.status_code}")


class Escalones(LoadTestShape):
    """10 -> 25 -> 50 -> 100 usuarios simultáneos, 45 s por escalón."""
    escalones = [(45, 10), (90, 25), (135, 50), (180, 100)]

    def tick(self):
        tiempo = self.get_run_time()
        for limite, usuarios in self.escalones:
            if tiempo < limite:
                return usuarios, 10
        return None
