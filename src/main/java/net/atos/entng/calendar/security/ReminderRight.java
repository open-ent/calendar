package net.atos.entng.calendar.security;

import com.mongodb.client.model.Filters;
import fr.wseduc.mongodb.MongoDb;
import fr.wseduc.mongodb.MongoQueryBuilder;
import fr.wseduc.webutils.http.Binding;
import io.vertx.core.Handler;
import io.vertx.core.http.HttpServerRequest;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import net.atos.entng.calendar.core.constants.Rights;
import net.atos.entng.calendar.helpers.WorkflowHelper;
import org.bson.conversions.Bson;
import org.entcore.common.http.filter.ResourcesProvider;
import org.entcore.common.user.UserInfos;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Rappel d'un événement : il faut l'accès à l'application et à l'un des agendas de l'événement.
 * Exemple : un élève met un rappel sur un événement de l'agenda de sa classe, pas sur celui d'un agenda qu'il ne voit pas.
 */
public class ReminderRight implements ResourcesProvider {

    @Override
    public void authorize(HttpServerRequest request, Binding binding, UserInfos user, Handler<Boolean> handler) {
        final String eventId = request.params().get("eventId");
        if (eventId == null || eventId.trim().isEmpty() || !WorkflowHelper.hasRight(user, Rights.VIEW)) {
            handler.handle(false);
            return;
        }
        request.pause();
        final MongoDb mongo = MongoDb.getInstance();
        mongo.findOne("calendarevent", new JsonObject().put("_id", eventId), found -> {
            final JsonObject event = found.body().getJsonObject("result");
            final List<String> calendars = calendars(event);
            if (calendars.isEmpty()) {
                request.resume();
                handler.handle(false);
                return;
            }
            mongo.count("calendar", MongoQueryBuilder.build(visibles(calendars, user)), counted -> {
                request.resume();
                handler.handle("ok".equals(counted.body().getString("status")) && counted.body().getInteger("count", 0) > 0);
            });
        });
    }

    /** Agendas de l'événement ; liste vide si l'événement n'existe pas. */
    static List<String> calendars(JsonObject event) {
        final List<String> ids = new ArrayList<>();
        final Object value = event == null ? null : event.getValue("calendar");
        if (value instanceof JsonArray) {
            ((JsonArray) value).forEach(id -> ids.add(String.valueOf(id)));
        } else if (value instanceof String) {
            ids.add((String) value);
        }
        return ids;
    }

    /** Parmi ces agendas, ceux dont l'usager est propriétaire ou qui lui sont partagés, directement ou par un groupe. */
    static Bson visibles(List<String> calendars, UserInfos user) {
        final List<String> groups = user.getGroupsIds() == null ? Collections.emptyList() : user.getGroupsIds();
        return Filters.and(
                Filters.in("_id", calendars),
                Filters.or(
                        Filters.eq("owner.userId", user.getUserId()),
                        Filters.eq("shared.userId", user.getUserId()),
                        Filters.in("shared.groupId", groups)));
    }
}
