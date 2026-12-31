package com.pxec.aurapoty;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteCursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Base SQLite y fotos dentro de la tablet.
 * Todo corre en un solo hilo: en Android una transacción pertenece al hilo que la empezó.
 */
@CapacitorPlugin(name = "Tableta")
public class TabletaPlugin extends Plugin {

    private static final String BASE = "aura-poty.sqlite";
    private static final String RUTA_FOTO = "^fotos/[0-9a-f-]{36}\\.webp$";
    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private SQLiteDatabase base;

    private interface Tarea {
        JSObject hacer() throws Exception;
    }

    private void enHilo(PluginCall llamada, Tarea tarea) {
        hilo.execute(() -> {
            try {
                llamada.resolve(tarea.hacer());
            } catch (Exception e) {
                llamada.reject(e.getMessage() != null ? e.getMessage() : e.toString(), e);
            }
        });
    }

    @PluginMethod
    public void abrir(PluginCall llamada) {
        enHilo(llamada, () -> {
            if (base == null || !base.isOpen()) {
                base = getContext().openOrCreateDatabase(BASE, Context.MODE_PRIVATE, null);
                base.setForeignKeyConstraintsEnabled(true);
                try (Cursor c = base.rawQuery("PRAGMA synchronous = FULL", null)) {
                    c.moveToFirst();
                }
            } else if (base.inTransaction()) {
                // La pantalla se recargó en medio de un guardado: lo que quedó a medias no vale.
                base.endTransaction();
            }
            return new JSObject().put("carpeta", getContext().getFilesDir().getAbsolutePath());
        });
    }

    @PluginMethod
    public void consultar(PluginCall llamada) {
        enHilo(llamada, () -> {
            Object[] valores = valores(llamada);
            JSArray filas = new JSArray();
            try (
                Cursor c = base.rawQueryWithFactory(
                    (db, conductor, tabla, consulta) -> {
                        for (int i = 0; i < valores.length; i++) DatabaseUtils.bindObjectToProgram(consulta, i + 1, valores[i]);
                        return new SQLiteCursor(conductor, tabla, consulta);
                    },
                    llamada.getString("sql"),
                    null,
                    null
                )
            ) {
                while (c.moveToNext()) {
                    JSONObject fila = new JSONObject();
                    for (int i = 0; i < c.getColumnCount(); i++) fila.put(c.getColumnName(i), valor(c, i));
                    filas.put(fila);
                }
            }
            return new JSObject().put("filas", filas);
        });
    }

    @PluginMethod
    public void ejecutar(PluginCall llamada) {
        enHilo(llamada, () -> {
            base.execSQL(llamada.getString("sql"), valores(llamada));
            return new JSObject();
        });
    }

    @PluginMethod
    public void empezar(PluginCall llamada) {
        enHilo(llamada, () -> {
            base.beginTransaction();
            return new JSObject();
        });
    }

    @PluginMethod
    public void confirmar(PluginCall llamada) {
        enHilo(llamada, () -> {
            base.setTransactionSuccessful();
            base.endTransaction();
            return new JSObject();
        });
    }

    @PluginMethod
    public void deshacer(PluginCall llamada) {
        enHilo(llamada, () -> {
            if (base.inTransaction()) base.endTransaction();
            return new JSObject();
        });
    }

    @PluginMethod
    public void guardarFoto(PluginCall llamada) {
        enHilo(llamada, () -> {
            String ruta = llamada.getString("ruta", "");
            if (!ruta.matches(RUTA_FOTO)) throw new IOException("Ruta de foto no válida");
            File destino = new File(getContext().getFilesDir(), ruta);
            File carpeta = destino.getParentFile();
            if (!carpeta.isDirectory() && !carpeta.mkdirs()) throw new IOException("No se pudo crear la carpeta de fotos");
            // Primero a un archivo aparte: si se corta en el medio, no queda una foto rota.
            File parcial = new File(destino.getPath() + ".tmp");
            try (FileOutputStream salida = new FileOutputStream(parcial)) {
                salida.write(Base64.decode(llamada.getString("datos", ""), Base64.DEFAULT));
                salida.getFD().sync();
            }
            if (!parcial.renameTo(destino)) throw new IOException("No se pudo guardar la foto");
            return new JSObject();
        });
    }

    @PluginMethod
    public void compartirPdf(PluginCall llamada) {
        enHilo(llamada, () -> {
            File carpeta = new File(getContext().getCacheDir(), "catalogos");
            if (!carpeta.isDirectory() && !carpeta.mkdirs()) throw new IOException("No se pudo preparar el archivo");
            File[] viejos = carpeta.listFiles();
            if (viejos != null) for (File f : viejos) f.delete();
            String nombre = llamada.getString("nombre", "Catálogo").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
            File archivo = new File(carpeta, nombre + "." + llamada.getString("extension", "pdf"));
            try (FileOutputStream salida = new FileOutputStream(archivo)) {
                salida.write(Base64.decode(llamada.getString("datos", ""), Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", archivo);
            Intent mandar = new Intent(Intent.ACTION_SEND)
                .setType(llamada.getString("tipo", "application/pdf"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            mandar.setClipData(ClipData.newRawUri(nombre, uri));
            getActivity().startActivity(Intent.createChooser(mandar, llamada.getString("titulo", "Compartir catálogo")));
            return new JSObject();
        });
    }

    @PluginMethod
    public void borrarTodo(PluginCall llamada) {
        enHilo(llamada, () -> {
            if (base != null) base.close();
            base = null;
            getContext().deleteDatabase(BASE);
            File[] fotos = new File(getContext().getFilesDir(), "fotos").listFiles();
            if (fotos != null) for (File f : fotos) f.delete();
            return new JSObject();
        });
    }

    private static Object[] valores(PluginCall llamada) throws JSONException {
        JSArray lista = llamada.getArray("params", new JSArray());
        Object[] v = new Object[lista.length()];
        for (int i = 0; i < v.length; i++) v[i] = lista.isNull(i) ? null : lista.get(i);
        return v;
    }

    private static Object valor(Cursor c, int i) {
        switch (c.getType(i)) {
            case Cursor.FIELD_TYPE_NULL:
                return JSONObject.NULL;
            case Cursor.FIELD_TYPE_INTEGER:
                return c.getLong(i);
            case Cursor.FIELD_TYPE_FLOAT:
                return c.getDouble(i);
            default:
                return c.getString(i);
        }
    }
}
