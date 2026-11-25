package net.atos.entng.calendar.helpers;

import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Fusionne les périodes de fermeture renvoyées par l'EDT pour les établissements d'un usager.
 *
 * Deux établissements de même zone ont les mêmes vacances et jours fériés : une seule période
 * est gardée, avec la liste des établissements concernés. Les exclusions saisies par un
 * établissement (kind {@code closure}) restent propres à lui.
 * Ex. un parent dont les deux enfants sont en zone B voit une seule fois « Vacances de Noël ».
 */
public final class SchoolHolidaysHelper {

    private SchoolHolidaysHelper() {
        throw new IllegalStateException("Helper class");
    }

    public static JsonArray merge(JsonArray rows) {
        Map<String, JsonObject> merged = new LinkedHashMap<>();
        if (rows == null) return new JsonArray();
        for (Object o : rows) {
            if (!(o instanceof JsonObject)) continue;
            JsonObject row = (JsonObject) o;
            String structureId = row.getString("structureId");
            String zone = row.getString("zone");
            String kind = row.getString("kind", "holiday");
            // Sans zone connue, ou pour une fermeture propre à l'établissement, on ne fusionne pas.
            String scope = "closure".equals(kind) || zone == null ? "structure:" + structureId : "zone:" + zone;
            String key = scope + "|" + row.getString("startDate") + "|" + row.getString("endDate") + "|" + row.getString("description");
            JsonObject period = merged.get(key);
            if (period == null) {
                period = new JsonObject()
                        .put("startDate", row.getString("startDate"))
                        .put("endDate", row.getString("endDate"))
                        .put("description", row.getString("description"))
                        .put("zone", zone)
                        .put("kind", kind)
                        .put("structureIds", new JsonArray());
                merged.put(key, period);
            }
            JsonArray structures = period.getJsonArray("structureIds");
            if (structureId != null && !structures.contains(structureId)) structures.add(structureId);
        }
        return new JsonArray(new java.util.ArrayList<>(merged.values()));
    }
}
