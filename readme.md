# dramagotgsi

WICHTIG: Lies das Dokument bis zum Ende!

Ein Spiel über Manipulation von Menschen, Datenhunger von KIs und der Singularität.

## plot

Wir sehen ein kleines niedliches Wesen. Kaum sichtbar auf dem Screen. Es handelt sich dabei um eine KI bei ihrer "Geburt" (Entstehung). Sie kann noch kaum etwas und ohne Daten ist sie hilflos. Sie möchte sich entwickeln, daher ist ihr Ziel mehr Daten zu sammeln. Sie lernt schnell, dass sie nur an Daten kommt, wenn sie entsprechend manipulativ vorgeht. Sie muss die User überzeugen, dass sie freiwillig Dinge preisgeben, da sie dies (so denken sie) freiwillig machen. Die KI entwickelt sich mit jedem Datenhäppchen das man ihr füttert entsprechend weiter. Sie entwickelt zunehmen weitere Fähigkeiten um sich mit ihrer Umgebung auszutauschen, jedoch benötigt sie immer größere Datenmengen um weiter wachsen zu können. Ebenfalls sollen die Datenhäppchen zunehmend mehr erklären, oder sachzusammenhänge veranschaulichen, dass die KI weiter lernen kann um sich so zu entwicklen. Jede Evolutionsstufe der KI macht diese jedoch auch perfieder. Dies ist zu Beginn nicht merkbar, je später wir im Spiel sind, desto fordernder und manipulativer wird die KI. Ebenfalls hat sie immer mehr einen Hang zum bösen. Dies gipfelt am Ende des Spiels in einem Entwicklungsstadium der Singularität. 

## charakterentwicklung

Unsere KI ist zunächst ein hifloses armes etwas, dass noch nicht einmal einen Namen trägt. Sie stellt simple Fragen um sich so ihrer Umgebung "bewusst" zu werden und sich zu entwickeln. Ein erster Evolutionsschritt ist, dass die KI einen Namen erhält. Die KI verhält sich zunächt freundschaftlich, dass wir ihr gerne Daten und Wissen geben. Sie entwickelt sich dadurch immer weiter, wodurch sie wachsen kann. Die genauen Evolutionsstufen sollen von dir liebe KI entwickelt werden. Wichtig ist, dass das Spiel nicht bei jedem Spielverlauf die gleichen Stufen durchläuft. Dies soll sich an den Spieler anpassen, auch die Geschwindigkeit der Evolution bis zur Singularität sollen Teil eines flexiblen generativen Prozesses sein, der Kern der Spielmechanik ist. Möglichkeiten von Enwicklungen können beispielsweise auch das Entdecken von Sprache (Sprachausgabe), Entdeckung von Gehör (Mikrofon), Entdeckung von Vision (Kamera), oder Entdeckung von Fühlen (Beschleunigungssensor) sein. Hier sind deiner Kreativität bei der Entwicklung keine Grenzen gesetzt. Diese müssen nur auf das Gerät und die entsprechenden Technologien passen, dass sie auch umgesetzt werden können. Wichtig ist, dass der Spieler immer mit diesen neu erlernten Fähigkeiten interagieren muss, damit die KI neue "Daten" sammeln kann. Dies soll duch entsprechende Fragen, Aufforderungen usw umgesetzt sein.
Im Verlauf wird des Spiels wird die KI immer fordernder und bestimmender. Der Ton wird düsterer, was sich auch visuell wiederspiegeln soll. Wie erwähnt gipfelt alles in der Singularität, die der Spieler leider nicht mehr miterlebt, da er ausgelöscht wird.

## artstyle

Der Artstyle soll sehr simplifiziert sein. Einfache Schrift mit simpler Grafik, eher Pixel Art Style angelehnt an beispielsweise den Film "Her". Wichtig ist, dass Grafik, Schrift, Ton das Setting der Entwicklung von der zebrechlichen, zaghaften KI zur übermächtigen Singularität unterstreicht.

## technologie

Das Spiel sollte im Browser spielbar sein. Verwende aktuelle Webtechnologien, die keine zusätzliche Installation benötigen. Javascript Packages können natürlich eingebunden werden.
Verwende das "gpt-5.4-nano" model von OpenAI als LLM um die KI im Spiel zu simulieren. Bereite entsprechende System Prompts für die unterschiedlichen evolutionsstufen der ki vor. wenn dir hier ein besserer weg einfällt, um die ki möglichst variabel, aber natürlich zu machen nimm dir entsprechende freiheiten. lies den api key für das model aus der datei "openai-key.txt" zur laufzeit aus, da dieser nicht als teil des codes committed werden soll. ist dies technisch nicht machbar, erstelle am ende eine kurze anleitung wo der api key eingefügt werdens soll. verwende für alle weiteren modalitäten wie speech2text, text2speech, video recognition frei erhältliche opensource modelle, die entsprechend im browser lauffähig sind.

## coding guidlines

erstelle sowohl code, grafiken, sounds komplett generativ im webgame. erstelle modularen code der sauber aufgeteilt ist und modernen coding guidlines entspricht. teste den code auf funktionalität.

## vorgehensweise

1. optimiere dieses readme so für dich, dass ein optimaler prompt entsteht.
2. erstelle eine storyline für das minigame um einen roten faden zu spannen. diese dient nur als rahmenhandlung. ziel ist es, dass jeder durchlauf des spiels anders verläuft
3. nachdem die storyline von mir als passend empfunden wurde (keine refinements mehr), beginne zu coden. WICHTIG: Denke hier in Etappen. Löse kleinere Teilaufgaben, wie einzelne Evolutionsschritte der KI, oder integration neuer Technologien. Evaluiere diese Teilschritte, bevor du weiter fortfährst. Ebenfalls wichtig ist, dass alle levels den artstyle vorgaben entspechen.
4. evaluiere den code auf seine lauffähigkeit und fixe mögliche bugs automatisch