FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY agent/requirements.txt agent/
RUN pip install --no-cache-dir --disable-pip-version-check -r agent/requirements.txt
COPY agent/ agent/
COPY demo/assets/sushi.jpg demo/assets/pizza.jpg demo/assets/
USER 10001:10001
RUN python -m pytest -q -p no:cacheprovider agent
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import json,urllib.request,sys; sys.exit(not json.load(urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=4))['ready'])"
CMD ["python","-m","uvicorn","agent.api:app","--host","0.0.0.0","--port","8000","--no-access-log","--no-proxy-headers"]
