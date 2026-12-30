package net.atos.entng.calendar.security;

import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import fr.wseduc.mongodb.MongoQueryBuilder;
import org.entcore.common.user.UserInfos;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

public class ReminderRightTest {

    @Test
    public void agendasDeLEvenement() {
        assertEquals(Arrays.asList("a", "b"), ReminderRight.calendars(new JsonObject().put("calendar", new JsonArray().add("a").add("b"))));
        assertEquals(Collections.emptyList(), ReminderRight.calendars(null));
        assertEquals(Collections.emptyList(), ReminderRight.calendars(new JsonObject()));
    }

    @Test
    public void rechercheLimiteeALUsagerEtSesGroupes() {
        final UserInfos user = new UserInfos();
        user.setUserId("alice");
        user.setGroupsIds(Collections.singletonList("classe-4a"));
        final String query = MongoQueryBuilder.build(ReminderRight.visibles(Collections.singletonList("agenda"), user)).encode();
        assertTrue(query, query.contains("owner.userId") && query.contains("shared.userId") && query.contains("shared.groupId"));
        assertTrue(query, query.contains("alice") && query.contains("classe-4a") && query.contains("agenda"));
    }
}
