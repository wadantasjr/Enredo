import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Removes MethodParameters attributes from compiled classes. JDK 21 writes them with empty names for
 * synthetic and mandated constructor parameters, and the d8 shipped with Build Tools 34 fails on them.
 */
public final class StripMethodParameters {
    public static void main(String[] args) throws IOException {
        List<Path> files;
        try (Stream<Path> walk = Files.walk(Paths.get(args[0]))) {
            files = walk.filter(p -> p.toString().endsWith(".class")).collect(Collectors.toList());
        }
        for (Path file : files) Files.write(file, strip(Files.readAllBytes(file)));
    }

    private static byte[] strip(byte[] data) throws IOException {
        DataInputStream in = new DataInputStream(new ByteArrayInputStream(data));
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(data.length);
        DataOutputStream out = new DataOutputStream(bytes);
        out.writeInt(in.readInt());
        out.writeShort(in.readUnsignedShort());
        out.writeShort(in.readUnsignedShort());
        int count = in.readUnsignedShort();
        out.writeShort(count);
        String[] utf8 = new String[count];
        for (int i = 1; i < count; i++) {
            int tag = in.readUnsignedByte();
            out.writeByte(tag);
            switch (tag) {
                case 1: {
                    String text = in.readUTF();
                    utf8[i] = text;
                    out.writeUTF(text);
                    break;
                }
                case 3: case 4: case 9: case 10: case 11: case 12: case 17: case 18:
                    out.writeInt(in.readInt());
                    break;
                case 5: case 6:
                    out.writeLong(in.readLong());
                    i++;
                    break;
                case 7: case 8: case 16: case 19: case 20:
                    out.writeShort(in.readUnsignedShort());
                    break;
                case 15:
                    out.writeByte(in.readUnsignedByte());
                    out.writeShort(in.readUnsignedShort());
                    break;
                default:
                    throw new IOException("Unknown constant pool tag " + tag);
            }
        }
        for (int i = 0; i < 3; i++) out.writeShort(in.readUnsignedShort());
        int interfaces = in.readUnsignedShort();
        out.writeShort(interfaces);
        for (int i = 0; i < interfaces; i++) out.writeShort(in.readUnsignedShort());
        copyMembers(in, out, utf8, false);
        copyMembers(in, out, utf8, true);
        copyAttributes(in, out, utf8, false);
        return bytes.toByteArray();
    }

    private static void copyMembers(DataInputStream in, DataOutputStream out, String[] utf8, boolean methods)
            throws IOException {
        int count = in.readUnsignedShort();
        out.writeShort(count);
        for (int i = 0; i < count; i++) {
            for (int j = 0; j < 3; j++) out.writeShort(in.readUnsignedShort());
            copyAttributes(in, out, utf8, methods);
        }
    }

    private static void copyAttributes(DataInputStream in, DataOutputStream out, String[] utf8, boolean drop)
            throws IOException {
        int count = in.readUnsignedShort();
        ByteArrayOutputStream kept = new ByteArrayOutputStream();
        DataOutputStream keptOut = new DataOutputStream(kept);
        int keptCount = 0;
        for (int i = 0; i < count; i++) {
            int name = in.readUnsignedShort();
            byte[] body = new byte[in.readInt()];
            in.readFully(body);
            if (drop && "MethodParameters".equals(utf8[name])) continue;
            keptOut.writeShort(name);
            keptOut.writeInt(body.length);
            keptOut.write(body);
            keptCount++;
        }
        out.writeShort(keptCount);
        out.write(kept.toByteArray());
    }
}
