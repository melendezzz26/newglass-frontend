"""Sonda de disponibilidad (ISO/IEC 25023, fiabilidad - disponibilidad).

Consulta la web y la API cada INTERVALO segundos durante DURACION segundos y guarda cada muestra
en disponibilidad.csv (hora UTC, destino, código HTTP, tiempo de respuesta en ms).

Uso: python sonda_disponibilidad.py [duracion_s] [intervalo_s]
"""
import csv, os, sys, time
from datetime import datetime, timezone

import requests

DESTINOS = {
    "WEB": "https://melendezzz26.github.io/newglass-frontend/",
    "API": "https://newglass-api-staging-5f52e8e9b00c.herokuapp.com/health/live",
}
duracion = int(sys.argv[1]) if len(sys.argv) > 1 else 600
intervalo = int(sys.argv[2]) if len(sys.argv) > 2 else 5
salida = os.path.join(os.path.dirname(os.path.abspath(__file__)), "disponibilidad.csv")
sesion = requests.Session()
fin = time.monotonic() + duracion
with open(salida, "w", newline="") as archivo:
    escritor = csv.writer(archivo)
    escritor.writerow(["hora_utc", "destino", "codigo_http", "tiempo_ms"])
    while time.monotonic() < fin:
        for nombre, url in DESTINOS.items():
            inicio = time.perf_counter()
            try:
                codigo = sesion.get(url, timeout=10).status_code
            except requests.RequestException:
                codigo = 0
            escritor.writerow([datetime.now(timezone.utc).isoformat(timespec="seconds"), nombre, codigo,
                               round((time.perf_counter() - inicio) * 1000)])
        archivo.flush()
        time.sleep(intervalo)
