from contextlib import contextmanager
import os,subprocess,socket

@contextmanager
def postgres():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
    proc=subprocess.Popen(["node","tests/support/postgres.mjs",str(port)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    try:
        assert proc.stdout.readline().strip()=="READY"
        url=f"postgresql://postgres@127.0.0.1:{port}/postgres"
        env=dict(os.environ,DATABASE_URL=url,DIRECT_URL=url)
        subprocess.run(["node","lib/migrate.mjs"],env=env,check=True)
        yield env
    finally:
        proc.terminate()
        proc.wait()
