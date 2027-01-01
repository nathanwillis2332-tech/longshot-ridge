"""prop.py in.glb out.glb [triangles] : a dense generated object made light: welded along the seams first (else it falls into shreds), then decimated by Blender, then prep.py (upright, small textures: TEX=512). Makes human/charge.glb, the bomb runner's pack."""
import bpy,bmesh,sys,os,subprocess,tempfile
src,dst=sys.argv[1:3]; want=int(sys.argv[3]) if len(sys.argv)>3 else 3600; T=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'prop.glb')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); o=[x for x in bpy.data.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
b=bmesh.new(); b.from_mesh(o.data); n=len(b.verts); bmesh.ops.remove_doubles(b,verts=b.verts,dist=max(o.dimensions)*2e-5); print('welded',n,'->',len(b.verts)); b.to_mesh(o.data); b.free()
if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
m=o.modifiers.new('d','DECIMATE'); m.ratio=want/len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); o.data.shade_smooth(); bpy.ops.export_scene.gltf(filepath=T,export_format='GLB',export_image_format='JPEG')
subprocess.check_call([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'prep.py'),T,dst,'999999'])
