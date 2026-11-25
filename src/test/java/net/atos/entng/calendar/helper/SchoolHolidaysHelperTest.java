package net.atos.entng.calendar.helper;

import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import net.atos.entng.calendar.helpers.SchoolHolidaysHelper;
import org.junit.Assert;
import org.junit.Test;

public class SchoolHolidaysHelperTest {

    private static JsonObject row(String structureId, String zone, String start, String end, String description, String kind) {
        return new JsonObject().put("structureId", structureId).put("zone", zone).put("startDate", start)
                .put("endDate", end).put("description", description).put("kind", kind);
    }

    @Test
    public void merge_samePeriodSameZone_keepsOneWithBothStructures() {
        JsonArray rows = new JsonArray()
                .add(row("s1", "Zone B", "2026-12-19T00:00:00", "2027-01-03T23:59:59", "Vacances de Noël", "holiday"))
                .add(row("s2", "Zone B", "2026-12-19T00:00:00", "2027-01-03T23:59:59", "Vacances de Noël", "holiday"));
        JsonArray merged = SchoolHolidaysHelper.merge(rows);
        Assert.assertEquals(1, merged.size());
        Assert.assertEquals(new JsonArray().add("s1").add("s2"), merged.getJsonObject(0).getJsonArray("structureIds"));
        Assert.assertEquals("Zone B", merged.getJsonObject(0).getString("zone"));
    }

    @Test
    public void merge_differentZones_keepsBoth() {
        JsonArray rows = new JsonArray()
                .add(row("s1", "Zone A", "2027-02-13T00:00:00", "2027-02-28T23:59:59", "Vacances d'Hiver", "holiday"))
                .add(row("s2", "Zone B", "2027-02-20T00:00:00", "2027-03-07T23:59:59", "Vacances d'Hiver", "holiday"));
        Assert.assertEquals(2, SchoolHolidaysHelper.merge(rows).size());
    }

    @Test
    public void merge_closuresStayPerStructure() {
        JsonArray rows = new JsonArray()
                .add(row("s1", "Zone B", "2027-03-01T00:00:00", "2027-03-01T23:59:59", "Journée pédagogique", "closure"))
                .add(row("s2", "Zone B", "2027-03-01T00:00:00", "2027-03-01T23:59:59", "Journée pédagogique", "closure"));
        Assert.assertEquals(2, SchoolHolidaysHelper.merge(rows).size());
    }

    @Test
    public void merge_nullIsEmpty() {
        Assert.assertEquals(0, SchoolHolidaysHelper.merge(null).size());
    }
}
