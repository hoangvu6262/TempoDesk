using System.Text.Json;
using System.Text.Json.Nodes;
using TempoDesk.Application.WorkItems;

namespace TempoDesk.Tests.WorkItems;

public sealed class ProjectTemplatePayloadValidatorTests
{
    internal const string EmptyPayload = """
        {
          "backlogSprintEnabled": false,
          "statuses": [
            {"name":"To do","color":"gray","category":"todo","isDefault":true},
            {"name":"In progress","color":"blue","category":"in_progress","isDefault":false},
            {"name":"Done","color":"green","category":"done","isDefault":false}
          ],
          "tasks": []
        }
        """;

    [Fact]
    public void ValidPayloadPreservesOrderAndAllowsChildBeforeRoot()
    {
        var input = Input();
        Tasks(input).Add(Task("child", "root"));
        Tasks(input).Add(Task("root"));
        var result = Validate(input);

        Assert.Equal(WorkItemResultStatus.Success, result.Status);
        Assert.Equal(["To do", "In progress", "Done"], result.Value!.Statuses.Select(status => status.Name));
        Assert.Equal(["child", "root"], result.Value.Tasks.Select(task => task.Key));
        Assert.Equal("root", result.Value.Tasks[0].ParentKey);
        Assert.Equal("Review", Assert.Single(result.Value.Tasks[0].Labels));
        Assert.Null(result.Value.Tasks[1].EstimatedMinutes);
    }

    [Theory]
    [InlineData(0, "category", "\"unknown\"", "statuses[0].category")]
    [InlineData(1, "category", "\"todo\"", "statuses")]
    [InlineData(0, "isDefault", "false", "statuses")]
    [InlineData(1, "isDefault", "true", "statuses")]
    [InlineData(1, "isDefault", "true", "statuses[1].isDefault")]
    [InlineData(1, "name", "\" to do \"", "statuses[1].name")]
    [InlineData(1, "color", "\"yellow\"", "statuses[1].color")]
    public void RejectsInvalidColumns(int index, string field, string json, string path)
    {
        var input = Input();
        input["statuses"]![index]![field] = JsonNode.Parse(json);
        Reject(Validate(input), path);
    }

    [Theory]
    [InlineData("statuses", "{}")]
    [InlineData("tasks", "null")]
    [InlineData("backlogSprintEnabled", "null")]
    public void RejectsMalformedPayload(string field, string json)
    {
        var input = Input();
        input[field] = JsonNode.Parse(json);
        Reject(Validate(input), field);
    }

    [Fact]
    public void RejectsMissingRequiredFlagAndUnsupportedVersion()
    {
        var input = Input();
        input.Remove("backlogSprintEnabled");
        Reject(Validate(input), "payload");
        Reject(Validate(Input(), 2), "schemaVersion");
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("self")]
    [InlineData("cycle")]
    [InlineData("grandchild")]
    public void RejectsInvalidParents(string scenario)
    {
        var input = Input();
        Tasks(input).Add(Task("root", scenario == "cycle" ? "child" : null));
        Tasks(input).Add(Task("child", scenario switch
        {
            "missing" => "missing",
            "self" => "child",
            _ => "root"
        }));
        if (scenario == "grandchild")
            Tasks(input).Add(Task("grandchild", "child"));

        Reject(Validate(input), scenario == "grandchild" ? "tasks[2].parentKey" : "tasks[1].parentKey");
    }

    [Theory]
    [InlineData("key", "\"root\"", "tasks[1].key")]
    [InlineData("type", "\"bug\"", "tasks[1].type")]
    [InlineData("title", "\" \"", "tasks[1].title")]
    [InlineData("labels", "[\"Review\",\" review \"]", "tasks[1].labels[1]")]
    [InlineData("labels", "[null]", "tasks[1].labels[0]")]
    [InlineData("priority", "\"critical\"", "tasks[1].priority")]
    [InlineData("estimatedMinutes", "0", "tasks[1].estimatedMinutes")]
    [InlineData("estimatedMinutes", "1.5", "tasks[1].estimatedMinutes")]
    [InlineData("estimatedMinutes", "\"15\"", "tasks[1].estimatedMinutes")]
    public void RejectsInvalidTaskFields(string field, string json, string path)
    {
        var input = Input();
        Tasks(input).Add(Task("root"));
        var child = Task("child", "root");
        child[field] = JsonNode.Parse(json);
        Tasks(input).Add(child);
        Reject(Validate(input), path);
    }

    [Fact]
    public void CountsRootsAndSubtasksTogether()
    {
        var input = Input();
        for (var index = 0; index < 199; index++)
            Tasks(input).Add(Task($"root-{index}"));
        Tasks(input).Add(Task("child", "root-0"));
        Assert.Equal(WorkItemResultStatus.Success, Validate(input).Status);

        Tasks(input).Add(Task("extra", "root-0"));
        Reject(Validate(input), "tasks");
    }

    [Fact]
    public void RejectsOversizedPayload()
    {
        var input = Input();
        var task = Task("root");
        task["description"] = new string('x', 1_048_577);
        Tasks(input).Add(task);
        Reject(Validate(input), "payload");
    }

    private static JsonObject Input() => JsonNode.Parse(EmptyPayload)!.AsObject();
    private static JsonArray Tasks(JsonObject input) => input["tasks"]!.AsArray();

    private static JsonObject Task(string key, string? parent = null) => new()
    {
        ["key"] = key,
        ["parentKey"] = parent,
        ["type"] = parent is null ? "task" : "subtask",
        ["title"] = key,
        ["priority"] = "none",
        ["labels"] = new JsonArray(JsonValue.Create(" Review "))
    };

    private static WorkItemResult<ProjectTemplatePayload> Validate(JsonObject input, int version = 1) =>
        ProjectTemplatePayloadValidator.Validate(version, JsonSerializer.SerializeToElement(input));

    private static void Reject(WorkItemResult<ProjectTemplatePayload> result, string path)
    {
        Assert.Equal(WorkItemResultStatus.Invalid, result.Status);
        Assert.Contains(path, result.Errors!.Keys);
    }
}
