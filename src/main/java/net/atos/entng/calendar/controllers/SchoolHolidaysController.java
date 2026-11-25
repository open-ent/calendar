package net.atos.entng.calendar.controllers;

import fr.wseduc.rs.ApiDoc;
import fr.wseduc.rs.Get;
import fr.wseduc.security.ActionType;
import fr.wseduc.security.SecuredAction;
import io.vertx.core.eventbus.DeliveryOptions;
import io.vertx.core.http.HttpServerRequest;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import net.atos.entng.calendar.helpers.SchoolHolidaysHelper;
import org.entcore.common.controller.ControllerHelper;
import org.entcore.common.user.UserUtils;

import java.util.regex.Pattern;

/**
 * Vacances scolaires, jours fériés et fermetures des établissements de l'usager, affichés en
 * fond de l'agenda. Les données viennent de l'EDT (bus « fr.cgi.edt », action get-holidays),
 * qui les importe selon la zone de chaque établissement. Sans EDT, la liste est vide.
 * Ex. {@code GET /calendar/holidays?start=2026-12-01&end=2027-01-31}.
 */
public class SchoolHolidaysController extends ControllerHelper {

    private static final String EDT_BUS_ADDRESS = "fr.cgi.edt";
    private static final Pattern ISO_DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final long EDT_TIMEOUT_MS = 5000L;

    @Get("/holidays")
    @ApiDoc("Vacances scolaires et jours fériés des établissements de l'usager entre start et end (yyyy-MM-dd)")
    @SecuredAction(value = "", type = ActionType.AUTHENTICATED)
    public void getHolidays(final HttpServerRequest request) {
        String start = request.getParam("start");
        String end = request.getParam("end");
        if (start == null || end == null || !ISO_DATE.matcher(start).matches() || !ISO_DATE.matcher(end).matches()) {
            badRequest(request, "calendar.holidays.range.invalid");
            return;
        }
        UserUtils.getUserInfos(eb, request, user -> {
            if (user == null || user.getStructures() == null || user.getStructures().isEmpty()) {
                renderJson(request, new JsonArray());
                return;
            }
            JsonObject message = new JsonObject()
                    .put("action", "get-holidays")
                    .put("structureIds", new JsonArray(user.getStructures()))
                    .put("startDate", start)
                    .put("endDate", end);
            eb.request(EDT_BUS_ADDRESS, message, new DeliveryOptions().setSendTimeout(EDT_TIMEOUT_MS), ar -> {
                if (ar.failed()) {
                    log.warn("[Calendar@SchoolHolidaysController] EDT unavailable: " + ar.cause().getMessage());
                    renderJson(request, new JsonArray());
                    return;
                }
                JsonObject body = (JsonObject) ar.result().body();
                if (body == null || !"ok".equals(body.getString("status"))) {
                    log.warn("[Calendar@SchoolHolidaysController] EDT error: " + (body == null ? "no body" : body.getString("message")));
                    renderJson(request, new JsonArray());
                    return;
                }
                renderJson(request, SchoolHolidaysHelper.merge(body.getJsonArray("result", new JsonArray())));
            });
        });
    }
}
