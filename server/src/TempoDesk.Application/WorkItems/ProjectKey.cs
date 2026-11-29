using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace TempoDesk.Application.WorkItems;

public static class ProjectKey
{
    public static bool IsValid(string key) =>
        Regex.IsMatch(key, @"\A[A-Z][A-Z0-9]{1,7}\z");

    public static string Suggest(string name)
    {
        var normalized = new string(name.Replace('Đ', 'D').Replace('đ', 'd')
            .Normalize(NormalizationForm.FormD)
            .Where(value => CharUnicodeInfo.GetUnicodeCategory(value) != UnicodeCategory.NonSpacingMark)
            .ToArray()).ToUpperInvariant();
        var words = Regex.Split(normalized, "[^A-Z0-9]+");
        var initials = string.Concat(words
            .Where(word => word.Length > 0 && char.IsAsciiLetterUpper(word[0]))
            .Take(4).Select(word => word[0]));
        if (initials.Length >= 2)
            return initials;

        var fallback = string.Concat(string.Concat(words)
            .SkipWhile(char.IsAsciiDigit).Take(4));
        return fallback.Length >= 2 ? fallback : "PR";
    }
}
