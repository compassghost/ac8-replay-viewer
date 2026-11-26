import json,pathlib,re,tempfile,unittest,struct
import web_convert
from ac8_replay import lz4_block,FormatError,Reader,tagged_value
class CodecTests(unittest.TestCase):
 def test_lz4_literal(self):self.assertEqual(lz4_block(b'\x50hello',5),b'hello')
 def test_lz4_overlapping_match(self):self.assertEqual(lz4_block(b'\x15a\x01\x00',10),b'a'*10)
 def test_corrupt_lz4(self):
  for data,n in [(b'\x00\x00\x00',4),(b'\x50hi',5),(b'\x50hello',4),(b'\x50hello',6)]:
   with self.assertRaises(FormatError):lz4_block(data,n)
 def test_unicode_fstring(self):self.assertEqual(Reader(struct.pack('<i',-3)+'空中\0'.encode('utf-16le')).string(),'空中')
 def test_fstring_length_rejected(self):
  with self.assertRaises(FormatError):Reader(struct.pack('<i',2)+b'no').string()
 def test_native_struct_and_bool_flags(self):
  self.assertEqual(tagged_value({'data':struct.pack('<q',1234),'type':{'name':'StructProperty','params':[{'name':'DateTime'}]},'flags':8}),1234)
  self.assertTrue(tagged_value({'data':b'','type':{'name':'BoolProperty'},'flags':16}))
class WallpaperTests(unittest.TestCase):
 def test_standalone_page(self):
  page=b'<!doctype html><html lang="en" data-variant="demo"><script type="application/json" id="sample"></script>\n<script type="application/json" id="viewSettings"></script>\n<script type="module">"<html>"</script></html>'
  replay='{"name":"</script><b> \u00e9 \\\\u1"}'
  with tempfile.TemporaryDirectory() as folder:
   folder=pathlib.Path(folder);(folder/'page.html').write_bytes(page);(folder/'replay.json').write_text(replay,encoding='utf-8')
   web_convert.wallpaper(folder/'page.html',folder/'replay.json','{"follow":"player"}',folder/'out.html');out=(folder/'out.html').read_bytes()
   web_convert.wallpaper(folder/'out.html',folder/'replay.json','{"follow":"off"}',folder/'again.html');again=(folder/'again.html').read_bytes()
  def slot(html,name):return json.loads(re.search(b'id="'+name+b'">(.*?)</script>',html,re.S).group(1))
  self.assertIn(b'<html lang="en" data-variant="demo" data-standalone data-hideui>',out)
  self.assertEqual(slot(out,b'sample'),json.loads(replay));self.assertEqual(slot(out,b'viewSettings'),{'follow':'player'})
  self.assertEqual(out.count(b'</script>'),3)
  self.assertEqual(slot(again,b'viewSettings'),{'follow':'off'});self.assertEqual(again.count(b'data-hideui'),1)
  self.assertTrue(out.endswith(b'<script type="module">"<html>"</script></html>'))
if __name__=='__main__':unittest.main()
