import os, numpy as np
from PIL import Image
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(out, exist_ok=True)
a = (np.random.default_rng(1).random((6000, 8000, 3)) * 255).astype("uint8"); ex = Image.Exif(); ex[0x010f] = "Big"; ex.get_ifd(0x8825)[1] = "N"
Image.fromarray(a).save(os.path.join(out, "large.jpg"), quality=85, exif=ex)
