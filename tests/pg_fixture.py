from contextlib import contextmanager
import base64,os,subprocess,socket
# The extra fields every registration needs. The server only looks at how the photo starts.
photo=b"\xff\xd8\xff\xe0"+b"id"*200
form=dict(address="1 Test Street, Hyderabad",proof=base64.b64encode(photo).decode(),accept="on")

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
